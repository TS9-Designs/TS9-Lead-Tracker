import { firstName } from '../../src/lib/requests'
import { fromRow, fromUpdateRow, type LeadRow, type UpdateRow } from '../../src/lib/rows'
import { nudgeAlert, nudgeEmail } from '../lib/nudge-email'
import { dueNudges, type HistoryRow, type Member, type Nudge } from '../lib/nudges'
import { pushTo } from '../lib/push'
import { etDate, json, rest, type Env } from '../lib/server'

/**
 * Once a day, nudges whoever sent a proposal that has gone quiet: a phone alert for each lead and one email
 * listing them. proposal_nudges is claimed first, so a nudge is never sent twice.
 */
export async function sendNudges(env: Env, now = new Date()): Promise<Response> {
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(200, { skipped: 'not configured' })

  const [rows, updates, team] = await Promise.all([
    rest<LeadRow[]>(env, 'GET', 'leads?select=*&stage=eq.Proposal%20sent'),
    rest<UpdateRow[]>(env, 'GET', 'lead_updates?select=*'),
    rest<Member[]>(env, 'GET', 'team_members?select=email,name,role'),
  ])
  if (!rows.length) return json(200, { sent: 0 })
  const history = await rest<HistoryRow[]>(
    env,
    'GET',
    `lead_history?select=lead_id,changed_by,changes&action=eq.changed&lead_id=in.(${rows.map((r) => r.id).join(',')})&order=changed_at.desc`,
  )

  const due = dueNudges(rows.map(fromRow), updates.map(fromUpdateRow), history, team, etDate(now))
  const claimed: Nudge[] = []
  for (const n of due) {
    const won = await rest<unknown[]>(
      env,
      'POST',
      'proposal_nudges',
      { lead_id: n.lead.id, quiet_since: n.quietSince, step: n.step },
      'resolution=ignore-duplicates,return=representation',
    )
    if (won.length) claimed.push(n)
  }
  if (!claimed.length) return json(200, { sent: 0 })

  const appUrl = (env.APP_URL ?? 'https://tracker.ts9designs.com').replace(/\/+$/, '')
  const pushed = await pushTo(env, claimed.map((n) => ({ email: n.to.email, alert: nudgeAlert(n) })))
  const byPerson = new Map<string, Nudge[]>()
  for (const n of claimed) byPerson.set(n.to.email, [...(byPerson.get(n.to.email) ?? []), n])
  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(
      [...byPerson].map(([email, list]) => ({
        from: env.NOTIFY_FROM,
        to: [email],
        ...nudgeEmail(list[0].to.name?.trim() || firstName(email), list, appUrl),
      })),
    ),
  })
  if (!res.ok) {
    console.error('Nudge email failed', res.status, await res.text())
    return json(502, { error: 'Email failed' })
  }
  return json(200, pushed ? { sent: claimed.length, pushed } : { sent: claimed.length })
}

export default async () => {
  try {
    return await sendNudges(process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

// Every day at 14:00 UTC: 9am in New York in winter, 10am in summer.
export const config = { schedule: '0 14 * * *' }
