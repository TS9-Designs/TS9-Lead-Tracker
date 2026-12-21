import type { HistoryEntry } from './history'
import type { Payout } from './bonus'
import type { Lead, Payment } from './leads'
import type { LeadRequest } from './requests'

export interface Notice {
  id: string
  at: string
  /** Empty for a bonus payout, which belongs to no lead. */
  leadId: string
  leadName: string
  kind: 'request' | 'done' | 'payment' | 'payout'
  /** Who it came from. */
  from: string
  /** The request's text, or the amount paid. */
  body: string
  amount?: number
}

const same = (a: string | null, b: string) => !!a && a.toLowerCase() === b.toLowerCase()
const amountOf = (p: Payment) => Number(p.amount) || 0

/** Payments added in one change, by the amount added; a removed or edited payment is not news. */
function paid(e: HistoryEntry): number {
  const step = e.changes.payments as { from: Payment[] | null; to: Payment[] | null } | undefined
  if (e.action !== 'changed' || !step) return 0
  const before = (step.from ?? []).map(amountOf)
  let added = 0
  for (const a of (step.to ?? []).map(amountOf)) {
    const i = before.indexOf(a)
    if (i >= 0) before.splice(i, 1)
    else added += a
  }
  return added
}

/**
 * What `me` should hear about from the last 30 days, newest first: what others asked or @'d them about,
 * their own requests someone else marked done, payments someone else logged, and, for the person earning the
 * bonus, payouts of it.
 */
export function noticesFor(
  me: string,
  leads: Lead[],
  requests: LeadRequest[],
  history: HistoryEntry[],
  now = Date.now(),
  payouts: Payout[] = [],
  earnsBonus = false,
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
  for (const e of history) {
    const leadName = names.get(e.leadId)
    const amount = paid(e)
    if (leadName && amount > 0 && e.changedBy && !same(e.changedBy, me))
      out.push({ id: `payment-${e.id}`, at: e.changedAt, leadId: e.leadId, leadName, kind: 'payment', from: e.changedBy, body: '', amount })
  }
  if (earnsBonus)
    for (const p of payouts)
      if (!same(p.paidBy, me))
        out.push({ id: `payout-${p.id}`, at: p.createdAt, leadId: '', leadName: '', kind: 'payout', from: p.paidBy, body: p.note, amount: p.amount })
  return out.filter((n) => Date.parse(n.at) >= since).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 50)
}

/** How many came in after the list was last opened. */
export const unreadCount = (notices: Notice[], seenAt: string | null) => (seenAt ? notices.filter((n) => isNew(n, seenAt)).length : 0)

export const isNew = (n: Notice, seenAt: string | null) => !!seenAt && Date.parse(n.at) > Date.parse(seenAt)
