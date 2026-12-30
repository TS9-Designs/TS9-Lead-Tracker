import { bonusOf, paidTotal, PAID_STAGES, type Lead } from './leads'

export interface Payout {
  id: string
  amount: number
  paidOn: string // YYYY-MM-DD
  note: string
  paidBy: string
  createdAt: string
}

export interface PayoutRow {
  id: string
  amount: number | string
  paid_on: string
  note: string | null
  paid_by: string
  created_at: string
}

export const fromPayoutRow = (r: PayoutRow): Payout => ({
  id: r.id,
  amount: Number(r.amount),
  paidOn: r.paid_on,
  note: r.note ?? '',
  paidBy: r.paid_by,
  createdAt: r.created_at,
})

/** All the bonus earned on payments so far, what has been paid out, and what is still to pay. */
export function bonusBalance(leads: Lead[], paidOut: number) {
  const earned = Math.round(leads.reduce((a, l) => a + bonusOf(l), 0) * 100) / 100
  return { earned, paid: paidOut, owed: Math.max(0, Math.round((earned - paidOut) * 100) / 100) }
}

export const totalPaid = (payouts: Payout[]) => payouts.reduce((a, p) => a + p.amount, 0)

/** The day of a lead's latest payment, or '' if none is logged. */
export const lastPaid = (l: Lead) => l.payments.reduce((a, p) => (p.date > a ? p.date : a), '')

/**
 * The clients the bonus comes from: anyone with a payment logged, and paid clients still waiting on their first one,
 * so it can be added. The latest payment first; those with none at the end.
 */
export const bonusClients = (leads: Lead[]) =>
  leads
    .filter((l) => paidTotal(l) > 0 || PAID_STAGES.includes(l.stage))
    .sort((a, b) => lastPaid(b).localeCompare(lastPaid(a)) || a.name.localeCompare(b.name))
