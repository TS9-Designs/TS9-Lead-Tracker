import { fromRow, fromUpdateRow, type LeadRow, type UpdateRow } from '../../src/lib/rows'
import { etDate, json, rest, type Env } from '../lib/server'
import { weeklyEmail } from '../lib/weekly-email'
import { readMailchimp } from './mailchimp-summary'
import { readMetaAds } from './meta-ads-summary'

/** Emails everyone on the team the week's summary. Runs on its own every Monday morning (config below). */
export async function sendWeekly(env: Env, now = new Date()): Promise<Response> {
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(200, { skipped: 'not configured' })

  const [leads, updates, team, ads, email] = await Promise.all([
    rest<LeadRow[]>(env, 'GET', 'leads?select=*'),
    rest<UpdateRow[]>(env, 'GET', 'lead_updates?select=*'),
    rest<{ email: string }[]>(env, 'GET', 'team_members?select=email'),
    // The email still goes out if Meta or Mailchimp is down; it just leaves out that line.
    readMetaAds(env).catch((e) => (console.error(e), { configured: false as const })),
    readMailchimp(env).catch((e) => (console.error(e), { configured: false as const })),
  ])
  if (!team.length) return json(200, { skipped: 'nobody on the team' })

  const { subject, text } = weeklyEmail({
    leads: leads.map(fromRow),
    updates: updates.map(fromUpdateRow),
    ads,
    email,
    today: etDate(now),
    now,
    appUrl: (env.APP_URL ?? 'https://tracker.ts9designs.com').replace(/\/+$/, ''),
  })
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.NOTIFY_FROM, to: team.map((t) => t.email), subject, text }),
  })
  if (!res.ok) {
    console.error('Weekly email failed', res.status, await res.text())
    return json(502, { error: 'Email failed' })
  }
  return json(200, { sent: team.length })
}

export default async () => {
  try {
    return await sendWeekly(process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

// Mondays at 13:00 UTC: 8am in New York in winter, 9am in summer.
export const config = { schedule: '0 13 * * 1' }
