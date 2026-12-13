import { bonusOf, type Lead } from './leads'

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
