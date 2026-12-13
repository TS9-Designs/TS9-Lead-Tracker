import { fromRow, fromUpdateRow, type LeadRow, type UpdateRow } from '../../src/lib/rows'
import { etDate, json, rest, type Env } from '../lib/server'
import { weeklyEmail, type Role } from '../lib/weekly-email'
import { readMailchimp } from './mailchimp-summary'
import { readMetaAds } from './meta-ads-summary'

const DEFAULT_TO = 'Nadif <nadif@ts9designs.com> owner, team <info@ts9designs.com>'

/** "Nadif <nadif@x.com> owner, team <info@x.com>" → each name, address and role. A bare address is greeted as "team". */
export function recipients(list: string) {
  return list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^(.*?)\s*<([^>]+)>\s*(owner|marketing)?$/i)
    if (!m) return { name: 'team', email: s, role: 'team' as Role }
    return { name: m[1] || 'team', email: m[2].trim(), role: (m[3]?.toLowerCase() ?? 'team') as Role }
  })
}

/** Emails each person their own copy of the week's summary. Runs on its own every Monday morning (config below). */
export async function sendWeekly(env: Env, now = new Date()): Promise<Response> {
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(200, { skipped: 'not configured' })

  const to = recipients(env.WEEKLY_TO || DEFAULT_TO)
  const [leads, updates, payouts, ads, email] = await Promise.all([
    rest<LeadRow[]>(env, 'GET', 'leads?select=*'),
    rest<UpdateRow[]>(env, 'GET', 'lead_updates?select=*'),
    // Before bonus_payouts exists the email leaves out the balance.
    rest<{ amount: number | string }[]>(env, 'GET', 'bonus_payouts?select=amount').catch((e) => (console.error(e), null)),
    // The email still goes out if Meta or Mailchimp is down; it just leaves out that line.
    readMetaAds(env).catch((e) => (console.error(e), { configured: false as const })),
    readMailchimp(env).catch((e) => (console.error(e), { configured: false as const })),
  ])

  const data = {
    leads: leads.map(fromRow),
    updates: updates.map(fromUpdateRow),
    bonusPaid: payouts ? payouts.reduce((a, p) => a + Number(p.amount), 0) : undefined,
    ads,
    email,
    today: etDate(now),
    now,
    appUrl: (env.APP_URL ?? 'https://tracker.ts9designs.com').replace(/\/+$/, ''),
  }
  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(to.map((r) => ({ from: env.NOTIFY_FROM, to: [r.email], ...weeklyEmail({ ...data, name: r.name, role: r.role }) }))),
  })
  if (!res.ok) {
    console.error('Weekly email failed', res.status, await res.text())
    return json(502, { error: 'Email failed' })
  }
  return json(200, { sent: to.length })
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
