import { describe, expect, it } from 'vitest'
import { bySource } from '../../src/lib/sources'
import type { Lead } from '../../src/lib/leads'

let n = 0
const lead = (o: Partial<Lead>): Lead => ({
  id: String(n++), name: 'x', capturedAt: null, leadDate: '2026-03-01', source: 'Meta lead ad', sizeText: '', band: 'small',
  type: '', location: '', stage: 'Contacted', callDate: null, rate: 5, payments: [], quote: null, note: '',
  email: '', phone: '', owner: null, position: null, updatedBy: null, updatedAt: null, ...o,
})
const paying = (source: Lead['source'], amount: number, leadDate = '2026-03-01') =>
  lead({ source, leadDate, stage: 'Paid / started', payments: [{ date: '2027-01-10', amount }] })

describe('where paying clients come from', () => {
  const leads = [
    ...Array.from({ length: 8 }, () => lead({ source: 'Meta lead ad' })),
    paying('Meta lead ad', 3000),
    paying('Meta lead ad', 2000),
    lead({ source: 'Referral' }),
    paying('Referral', 1500),
    paying('Referral', 1000),
    paying('Website', 9000), // one lead: too few to call its share
    paying('Meta lead ad', 99999, '2025-06-01'), // another year
  ]

  it('counts leads, payers and everything they paid, by the year the lead came in', () => {
    expect(bySource(leads, '2026').rows).toEqual([
      { source: 'Website', leads: 1, paid: 1, fees: 9000 },
      { source: 'Meta lead ad', leads: 10, paid: 2, fees: 5000 },
      { source: 'Referral', leads: 3, paid: 2, fees: 2500 },
    ])
  })

  it('names the source that converts best, once it has enough leads, and the one that earns most', () => {
    const { converts, earns } = bySource(leads, '2026')
    expect(converts?.source).toBe('Referral')
    expect(earns?.source).toBe('Website')
  })

  it('counts a lead with a payment as paying, whatever its stage', () => {
    expect(bySource([lead({ stage: 'Lost', payments: [{ date: '2026-04-01', amount: 100 }] })], '2026').rows[0].paid).toBe(1)
  })

  it('has nothing to call out without payments', () => {
    expect(bySource([lead({}), lead({}), lead({})], '2026')).toMatchObject({ converts: null, earns: null })
  })
})
