import { firstName } from '../../src/lib/requests'
import { fromRow, fromUpdateRow, type LeadRow, type UpdateRow } from '../../src/lib/rows'
import { callsAlert, callsEmail } from '../lib/call-email'
import { todaysCalls, type Call } from '../lib/calls'
import type { Member } from '../lib/nudges'
import { pushTo } from '../lib/push'
import { etDate, etLabel, json, rest, type Env } from '../lib/server'

/** Every morning, tells whoever takes each of today's calls what is coming: one phone alert and one email each. */
export async function sendCalls(env: Env, now = new Date()): Promise<Response> {
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(200, { skipped: 'not configured' })

  const today = etDate(now)
  const rows = await rest<LeadRow[]>(env, 'GET', `leads?select=*&call_date=eq.${today}`)
  if (!rows.length) return json(200, { sent: 0 })
  const [updates, team] = await Promise.all([
    rest<UpdateRow[]>(env, 'GET', `lead_updates?select=*&lead_id=in.(${rows.map((r) => r.id).join(',')})`),
    rest<Member[]>(env, 'GET', 'team_members?select=email,name,role'),
  ])
  const calls = todaysCalls(rows.map(fromRow), updates.map(fromUpdateRow), team, today, etLabel(now).split(',')[0])
  if (!calls.length) return json(200, { sent: 0 })

  const byPerson = new Map<string, Call[]>()
  for (const c of calls) byPerson.set(c.to.email, [...(byPerson.get(c.to.email) ?? []), c])
  const appUrl = (env.APP_URL ?? 'https://tracker.ts9designs.com').replace(/\/+$/, '')
  const pushed = await pushTo(env, [...byPerson].map(([email, list]) => ({ email, alert: callsAlert(list) })))
  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(
      [...byPerson].map(([email, list]) => ({ from: env.NOTIFY_FROM, to: [email], ...callsEmail(list[0].to.name?.trim() || firstName(email), list, appUrl) })),
    ),
  })
  if (!res.ok) {
    console.error('Call email failed', res.status, await res.text())
    return json(502, { error: 'Email failed' })
  }
  return json(200, pushed ? { sent: calls.length, pushed } : { sent: calls.length })
}

export default async () => {
  try {
    return await sendCalls(process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

// Every day at 13:00 UTC: 8am in New York in winter, 9am in summer.
export const config = { schedule: '0 13 * * *' }
