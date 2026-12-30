import { describe, expect, it } from 'vitest'
import { bonusBalance, bonusClients, fromPayoutRow, lastPaid, totalPaid } from '../../src/lib/bonus'
import { dayLabel } from '../../src/lib/dates'
import type { Lead } from '../../src/lib/leads'
import { weeklyEmail } from '../lib/weekly-email'

const lead = (o: Partial<Lead> = {}): Lead => ({
  id: o.name ?? 'l1', name: 'Test', capturedAt: null, leadDate: '2026-11-01', source: 'Website', sizeText: '', band: 'small',
  type: '', location: '', stage: 'Paid / started', callDate: null, rate: 5, payments: [], quote: null, note: '',
  email: '', phone: '', owner: null, position: null, updatedBy: null, updatedAt: '2026-12-13T12:00:00Z', ...o,
})
const leads = [
  lead({ name: 'A', rate: 5, payments: [{ date: '2026-11-03', amount: 10000 }] }),
  lead({ name: 'B', rate: 10, payments: [{ date: '2026-12-09', amount: 3000 }] }),
]

describe('bonus paid out', () => {
  it('is what was earned on every payment, less what was paid out', () => {
    expect(bonusBalance(leads, 0)).toEqual({ earned: 800, paid: 0, owed: 800 })
    expect(bonusBalance(leads, 500)).toEqual({ earned: 800, paid: 500, owed: 300 })
    // Paying ahead never shows as a negative balance.
    expect(bonusBalance(leads, 1000).owed).toBe(0)
  })
  it('reads payouts the way the database sends them', () => {
    const p = fromPayoutRow({ id: 'p1', amount: '250.50', paid_on: '2026-12-01', note: null, paid_by: 'nadif@x.com', created_at: '2026-12-01T10:00:00Z' })
    expect(p).toEqual({ id: 'p1', amount: 250.5, paidOn: '2026-12-01', note: '', paidBy: 'nadif@x.com', createdAt: '2026-12-01T10:00:00Z' })
    expect(totalPaid([p, { ...p, id: 'p2', amount: 100 }])).toBe(350.5)
  })
  it('goes in both Monday emails, and is left out when payouts could not be read', () => {
    const base = { updates: [], ads: { configured: false as const }, email: { configured: false as const }, today: '2026-12-14', now: new Date('2026-12-14T13:00:00Z'), appUrl: 'https://t.example', leads }
    expect(weeklyEmail({ ...base, name: 'Nadif', role: 'owner', bonusPaid: 500 }).text).toContain('  • Bonus still to pay: $300 ($800 earned, $500 paid out).')
    expect(weeklyEmail({ ...base, name: 'Martin', role: 'marketing', bonusPaid: 500 }).text).toContain('  • Still to be paid to you: $300 ($800 earned, $500 paid out).')
    expect(weeklyEmail({ ...base, name: 'Nadif', role: 'owner' }).text).not.toContain('still to pay')
  })
})

describe('the clients the bonus came from', () => {
  it('lists everyone with a payment, the latest first, then paid clients still waiting on their first', () => {
    const all = [
      ...leads,
      lead({ name: 'C', stage: 'City approval' }),
      lead({ name: 'D', stage: 'Proposal sent' }),
      // Lost after paying something: what they paid still earned a bonus.
      lead({ name: 'E', stage: 'Lost', payments: [{ date: '2026-10-20', amount: 500 }] }),
    ]
    expect(bonusClients(all).map((l) => l.name)).toEqual(['B', 'A', 'E', 'C'])
    // The list it was given stays in its order.
    expect(all.map((l) => l.name)).toEqual(['A', 'B', 'C', 'D', 'E'])
  })
  it('knows the day of the latest payment, whatever order they were logged in', () => {
    expect(lastPaid(lead({ payments: [{ date: '2026-12-09', amount: 1 }, { date: '2026-11-03', amount: 1 }] }))).toBe('2026-12-09')
    expect(lastPaid(lead())).toBe('')
  })
  it('shows the year only for dates in another year', () => {
    const now = new Date('2026-12-30T12:00:00')
    expect(dayLabel('2026-12-09', now)).toBe('Dec 9')
    expect(dayLabel('2025-03-14', now)).toBe('Mar 14, 2025')
  })
})
