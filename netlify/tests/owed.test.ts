import { describe, expect, it } from 'vitest'
import { owedOf, stillOwed, type Lead } from '../../src/lib/leads'
import { describe as say, undoPatch, type HistoryEntry } from '../../src/lib/history'
import { weeklyEmail } from '../lib/weekly-email'

const lead = (o: Partial<Lead> = {}): Lead => ({
  id: o.name ?? 'l1', name: 'Test', capturedAt: null, leadDate: '2026-12-01', source: 'Website', sizeText: '', band: 'small',
  type: '', location: '', stage: 'Paid / started', callDate: null, rate: 5, payments: [], quote: null, note: '',
  email: '', phone: '', owner: null, position: null, updatedBy: null, updatedAt: '2026-12-13T12:00:00Z', ...o,
})
const paid = (...amounts: number[]) => amounts.map((amount) => ({ date: '2026-12-01', amount }))

describe('what clients still owe', () => {
  it('is the price quoted less what came in, once they have started', () => {
    expect(owedOf(lead({ quote: 12000, payments: paid(3000, 500) }))).toBe(8500)
    expect(owedOf(lead({ stage: 'City approval', quote: 12000, payments: paid(3000) }))).toBe(9000)
    expect(owedOf(lead({ quote: 12000, payments: paid(12000, 100) }))).toBe(0)
    // Not owed yet while it is only a proposal, and nothing to go on without a price.
    expect(owedOf(lead({ stage: 'Proposal sent', quote: 12000 }))).toBe(0)
    expect(owedOf(lead({ quote: null, payments: paid(3000) }))).toBe(0)
  })
  it('lists who owes, the most first', () => {
    const leads = [
      lead({ name: 'Small', quote: 5000, payments: paid(4000) }),
      lead({ name: 'Done', quote: 5000, payments: paid(5000) }),
      lead({ name: 'Big', quote: 20000, payments: paid(5000) }),
    ]
    expect(stillOwed(leads).map((l) => l.name)).toEqual(['Big', 'Small'])
  })
  it('says what happened to the price in the history, and can undo it', () => {
    const entry = (from: unknown, to: unknown): HistoryEntry => ({ id: 'h', leadId: 'l1', action: 'changed', changes: { quote: { from, to } }, changedBy: 'nadif@ts9designs.com', changedAt: '2026-12-12T15:00:00Z' })
    expect(say(entry(null, 12000))).toBe('Nadif set the price quoted to $12,000')
    expect(say(entry('12000', 11500))).toBe('Nadif changed the price quoted from $12,000 to $11,500')
    expect(say(entry(12000, null))).toBe('Nadif cleared the price quoted')
    expect(undoPatch(entry(null, 12000), lead({ quote: 12000 }))).toEqual({ quote: null })
    expect(undoPatch(entry('12000', 11500), lead({ quote: 11500 }))).toEqual({ quote: 12000 })
  })
  it('goes in the owner\'s Monday email', () => {
    const base = { name: 'Nadif', role: 'owner' as const, updates: [], ads: { configured: false as const }, email: { configured: false as const }, today: '2026-12-14', now: new Date('2026-12-14T13:00:00Z'), appUrl: 'https://t.example' }
    const { text } = weeklyEmail({ ...base, leads: [lead({ name: 'Big', quote: 20000, payments: paid(5000) }), lead({ name: 'Small', quote: 5000, payments: paid(4000) })] })
    expect(text).toContain('  • Still owed: $16,000 from 2 clients, most from Big ($15,000).')
    expect(weeklyEmail({ ...base, leads: [lead()] }).text).not.toContain('Still owed')
  })
  it('tells marketing the bonus still to come from it', () => {
    const base = { name: 'Martin', role: 'marketing' as const, updates: [], ads: { configured: false as const }, email: { configured: false as const }, today: '2026-12-14', now: new Date('2026-12-14T13:00:00Z'), appUrl: 'https://t.example' }
    const { text } = weeklyEmail({ ...base, leads: [lead({ name: 'Big', quote: 20000, payments: paid(5000) }), lead({ name: 'Small', rate: 10, quote: 5000, payments: paid(4000) })] })
    expect(text).toContain('  • $850 more to come once clients pay the $16,000 they still owe on their quotes.')
    expect(weeklyEmail({ ...base, leads: [lead()] }).text).not.toContain('more to come')
  })
})
