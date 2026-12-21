import { firstName } from '../../src/lib/requests'
import { money } from '../../src/lib/leads'
import { owedLine, payoutEmail } from '../lib/payout-email'
import { pushTo } from '../lib/push'
import { clip, json, rest, teamEmail, type Env } from '../lib/server'

interface PayoutRow { id: string; amount: number | string; note: string | null; notified_at: string | null }
interface Member { email: string; name?: string | null; role?: 'owner' | 'marketing' | null }
interface LeadRow { rate: number | null; payments: { amount?: unknown }[] | null }

/** Bonus earned on every payment so far, less everything paid out. */
export function stillOwed(leads: LeadRow[], payouts: { amount: number | string }[]): number {
  const earned = leads.reduce((a, l) => a + ((l.payments ?? []).reduce((s, p) => s + (Number(p.amount) || 0), 0) * (Number(l.rate) || 0)) / 100, 0)
  const paid = payouts.reduce((a, p) => a + Number(p.amount), 0)
  return Math.max(0, Math.round((earned - paid) * 100) / 100)
}

/**
 * Tells the bonus earner when the owner records a payout: a phone alert and an email. The amount comes from the
 * database, not the caller, and notified_at is claimed first, so each payout is announced once.
 */
export async function handlePayout(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(200, { skipped: 'not configured' })

  const sender = await teamEmail(req, env)
  if (!sender) return json(401, { error: 'Sign in first' })
  let id = ''
  try {
    id = String(((await req.json()) as { payoutId?: unknown }).payoutId ?? '')
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: 'Bad payout id' })

  const team = await rest<Member[]>(env, 'GET', 'team_members?select=email,name,role')
  if (team.find((m) => m.email.toLowerCase() === sender)?.role !== 'owner') return json(403, { error: 'Only the owner pays bonuses' })

  const now = new Date().toISOString()
  const [payout] = await rest<PayoutRow[]>(env, 'PATCH', `bonus_payouts?id=eq.${id}&notified_at=is.null`, { notified_at: now })
  if (!payout) return json(200, { skipped: 'already handled or removed' })

  const to = team.filter((m) => m.role === 'marketing' && m.email.toLowerCase() !== sender)
  if (!to.length) return json(200, { sent: 0 })

  const [leads, payouts] = await Promise.all([
    rest<LeadRow[]>(env, 'GET', 'leads?select=rate,payments'),
    rest<{ amount: number | string }[]>(env, 'GET', 'bonus_payouts?select=amount'),
  ])
  const senderRow = team.find((m) => m.email.toLowerCase() === sender)
  const news = {
    sender: senderRow?.name?.trim() || firstName(sender),
    amount: Number(payout.amount),
    note: clip(payout.note, 200),
    owed: stillOwed(leads, payouts),
    appUrl: (env.APP_URL ?? 'https://tracker.ts9designs.com').replace(/\/+$/, ''),
  }

  const pushed = await pushTo(
    env,
    to.map((m) => ({
      email: m.email,
      alert: {
        title: `💰 ${news.sender} paid your bonus: ${money(news.amount)}`,
        body: `${news.note ? `${news.note}. ` : ''}${owedLine(news.owed)}`,
        url: '/',
        tag: `payout-${id}`,
      },
    })),
  )
  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(to.map((m) => ({ from: env.NOTIFY_FROM, to: [m.email], ...payoutEmail({ ...news, name: m.name?.trim() || firstName(m.email) }) }))),
  })
  if (!res.ok) {
    console.error('Email failed', res.status, await res.text())
    return json(502, { error: 'Email failed' })
  }
  return json(200, pushed ? { sent: to.length, pushed } : { sent: to.length })
}

export default async (req: Request) => {
  try {
    return await handlePayout(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

export const config = { path: '/api/notify-payout' }
