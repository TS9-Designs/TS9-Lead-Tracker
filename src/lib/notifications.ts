import type { HistoryEntry } from './history'
import type { Payout } from './bonus'
import type { Lead, Payment } from './leads'
import type { LeadRequest } from './requests'
import type { Role } from './team'

export interface Notice {
  id: string
  at: string
  /** Empty for a bonus payout, which belongs to no lead. */
  leadId: string
  leadName: string
  /** 'payout' tells the person earning the bonus that some was paid; 'payout-recorded' tells the owner they recorded one. */
  kind: 'request' | 'done' | 'payment' | 'payout' | 'payout-recorded'
  /** Who it came from. */
  from: string
  /** The request's text, or the amount paid. */
  body: string
  amount?: number
}

const same = (a: string | null, b: string) => !!a && a.toLowerCase() === b.toLowerCase()
const amountOf = (p: Payment) => Number(p.amount) || 0

/**
 * What a change to a lead's payments brought in that nobody has been told about. `seen` holds the amounts
 * already announced and `before` the total before the change. Only a rise in the total counts, and only up to
 * the amounts not announced before, so a payment taken away and put back, or lowered and raised again, is not
 * news twice. Gives back the amounts to remember from now on.
 */
export function newMoney(seen: number[], before: number, after: Payment[]): { amount: number; seen: number[] } {
  const left = [...seen]
  const fresh: number[] = []
  for (const a of after.map(amountOf)) {
    const i = left.indexOf(a)
    if (i >= 0) left.splice(i, 1)
    else if (a > 0) fresh.push(a)
  }
  const gain = after.reduce((t, p) => t + amountOf(p), 0) - before
  const amount = Math.min(gain, fresh.reduce((t, a) => t + a, 0))
  return amount > 0 ? { amount, seen: [...seen, ...fresh] } : { amount: 0, seen }
}

type PaymentStep = { from: Payment[] | null; to: Payment[] | null }

/** The money each history entry brought in, by entry id, walking each lead's payment changes oldest first. */
function paidByEntry(history: HistoryEntry[]): Map<string, number> {
  const seen = new Map<string, number[]>()
  const out = new Map<string, number>()
  for (const e of [...history].sort((a, b) => Date.parse(a.changedAt) - Date.parse(b.changedAt))) {
    const step = e.changes.payments as PaymentStep | undefined
    if (e.action !== 'changed' || !step) continue
    const from = step.from ?? []
    const r = newMoney(seen.get(e.leadId) ?? from.map(amountOf), from.reduce((t, p) => t + amountOf(p), 0), step.to ?? [])
    seen.set(e.leadId, r.seen)
    if (r.amount > 0) out.set(e.id, r.amount)
  }
  return out
}

/**
 * What `me` should hear about from the last 30 days, newest first: what others asked or @'d them about,
 * their own requests someone else marked done, payments someone else logged, and bonus payouts someone else
 * recorded, which only the person earning the bonus and the owner hear about.
 */
export function noticesFor(
  me: string,
  leads: Lead[],
  requests: LeadRequest[],
  history: HistoryEntry[],
  now = Date.now(),
  payouts: Payout[] = [],
  role: Role | null = null,
): Notice[] {
  const since = now - 30 * 864e5
  const names = new Map(leads.map((l) => [l.id, l.name || '(no name)']))
  const out: Notice[] = []
  for (const r of requests) {
    const leadName = names.get(r.leadId)
    if (!leadName) continue
    if (same(r.to, me) && !same(r.from, me))
      out.push({ id: `request-${r.id}`, at: r.createdAt, leadId: r.leadId, leadName, kind: 'request', from: r.from, body: r.body })
    if (same(r.from, me) && r.doneAt && r.doneBy && !same(r.doneBy, me))
      out.push({ id: `done-${r.id}`, at: r.doneAt, leadId: r.leadId, leadName, kind: 'done', from: r.doneBy, body: r.body })
  }
  const paid = paidByEntry(history)
  for (const e of history) {
    const leadName = names.get(e.leadId)
    const amount = paid.get(e.id) ?? 0
    if (leadName && amount > 0 && e.changedBy && !same(e.changedBy, me))
      out.push({ id: `payment-${e.id}`, at: e.changedAt, leadId: e.leadId, leadName, kind: 'payment', from: e.changedBy, body: '', amount })
  }
  if (role)
    for (const p of payouts)
      if (!same(p.paidBy, me)) {
        const kind = role === 'marketing' ? 'payout' : 'payout-recorded'
        out.push({ id: `payout-${p.id}`, at: p.createdAt, leadId: '', leadName: '', kind, from: p.paidBy, body: p.note, amount: p.amount })
      }
  return out.filter((n) => Date.parse(n.at) >= since).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 50)
}

/** How many came in after the list was last opened. */
export const unreadCount = (notices: Notice[], seenAt: string | null) => (seenAt ? notices.filter((n) => isNew(n, seenAt)).length : 0)

export const isNew = (n: Notice, seenAt: string | null) => !!seenAt && Date.parse(n.at) > Date.parse(seenAt)
