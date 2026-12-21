import { firstName } from '../../src/lib/requests'
import { money, type Payment } from '../../src/lib/leads'
import { newMoney } from '../../src/lib/notifications'
import { paymentEmail } from '../lib/payment-email'
import { pushTo } from '../lib/push'
import { clip, json, rest, teamEmail, type Env } from '../lib/server'

interface LeadRow { id: string; name: string | null; rate: number | null; payments: Payment[] | null }
interface Member { email: string; name?: string | null; role?: 'owner' | 'marketing' | null }

/**
 * Emails the rest of the team when a lead's payments go up. The amount comes from the database, not the
 * caller, and payment_notices remembers the total and the amounts announced, so each payment is emailed once,
 * even if it is taken away and put back.
 */
export async function handlePayment(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(200, { skipped: 'not configured' })

  const sender = await teamEmail(req, env)
  if (!sender) return json(401, { error: 'Sign in first' })
  let id = ''
  try {
    id = String(((await req.json()) as { leadId?: unknown }).leadId ?? '')
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: 'Bad lead id' })

  const [lead] = await rest<LeadRow[]>(env, 'GET', `leads?select=id,name,rate,payments&id=eq.${id}`)
  if (!lead) return json(404, { error: 'No such lead' })
  const payments = lead.payments ?? []
  const total = payments.reduce((a, p) => a + (Number(p.amount) || 0), 0)

  // Claim the change before emailing, so two saves at once send one email.
  const [notice] = await rest<{ total: number; announced: number[] | null }[]>(env, 'GET', `payment_notices?select=total,announced&lead_id=eq.${id}`)
  const before = notice ? Number(notice.total) : 0
  if (total === before) return json(200, { skipped: 'nothing new' })
  const announced = (notice?.announced ?? []).map(Number)
  const { amount, seen } = newMoney(announced, before, payments)
  const now = new Date().toISOString()
  const claimed = notice
    ? await rest<unknown[]>(env, 'PATCH', `payment_notices?lead_id=eq.${id}&total=eq.${before}`, { total, announced: seen, updated_at: now })
    : await rest<unknown[]>(env, 'POST', 'payment_notices', { lead_id: id, total, announced: seen, updated_at: now }, 'resolution=ignore-duplicates,return=representation')
  if (!claimed.length) return json(200, { skipped: 'already handled' })
  if (!amount) return json(200, { skipped: total < before ? 'payment removed' : 'announced before' })

  const team = await rest<Member[]>(env, 'GET', 'team_members?select=email,name,role')
  const to = team.filter((m) => m.email.toLowerCase() !== sender)
  if (!to.length) return json(200, { sent: 0 })

  const appUrl = (env.APP_URL ?? 'https://tracker.ts9designs.com').replace(/\/+$/, '')
  const senderRow = team.find((m) => m.email.toLowerCase() === sender)
  const news = { sender: senderRow?.name?.trim() || firstName(sender), lead: clip(lead.name, 120) || 'A client', amount, total, rate: Number(lead.rate) || 0, appUrl }
  const pushed = await pushTo(
    env,
    to.map((m) => {
      const bonus = m.role === 'marketing' && news.rate > 0 ? ` Your bonus: ${money((news.amount * news.rate) / 100)}.` : ''
      return {
        email: m.email,
        alert: { title: `💸 ${news.lead} just paid ${money(news.amount)}`, body: `Logged by ${news.sender}. ${money(total)} paid so far.${bonus}`, url: `/?lead=${id}`, tag: `payment-${id}-${total}` },
      }
    }),
  )
  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(
      to.map((m) => ({ from: env.NOTIFY_FROM, to: [m.email], ...paymentEmail({ ...news, name: m.name?.trim() || firstName(m.email), role: m.role ?? null }) })),
    ),
  })
  if (!res.ok) {
    console.error('Email failed', res.status, await res.text())
    // Let the next save try again.
    await rest(env, 'PATCH', `payment_notices?lead_id=eq.${id}&total=eq.${total}`, { total: before, announced }, 'return=minimal')
    return json(502, { error: 'Email failed' })
  }
  return json(200, pushed ? { sent: to.length, pushed } : { sent: to.length })
}

export default async (req: Request) => {
  try {
    return await handlePayment(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

export const config = { path: '/api/notify-payment' }
