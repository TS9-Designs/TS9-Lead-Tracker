import { describe, expect, it } from 'vitest'
import type { Lead } from '../../src/lib/leads'
import { summarizeYear, yearsWithData } from '../../src/lib/years'

const lead = (leadDate: string, paid: [string, number][] = []) =>
  ({ leadDate, callDate: null, stage: 'New lead', band: 'small', rate: 5, payments: paid.map(([date, amount]) => ({ date, amount })) }) as unknown as Lead

describe('year summary', () => {
  const leads = [lead('2025-12-02'), lead('2026-01-05', [['2026-01-20', 900]]), lead('2026-02-01'), lead('2026-02-03')]

  it('lists the years and keeps each to its own months, newest first', () => {
    expect(yearsWithData(leads)).toEqual(['2025', '2026'])
    expect(summarizeYear(leads, '2026').rows.map((r) => r.month)).toEqual(['2026-02', '2026-01'])
  })
  it('adds up the year', () => {
    expect(summarizeYear(leads, '2026').total).toMatchObject({ leads: 3, fees: 900, bonus: 45 })
  })
  it('picks the best month by fees, or by leads when there are none', () => {
    expect(summarizeYear(leads, '2026').best?.month).toBe('2026-01')
    expect(summarizeYear(leads, '2025').best?.month).toBe('2025-12')
  })
})
