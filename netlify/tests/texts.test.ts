import { describe, expect, it } from 'vitest'
import type { Lead } from '../../src/lib/leads'
import { textsSummary } from '../../src/lib/texts'

let n = 0
const lead = (leadDate: string, extra: Partial<Lead> = {}) =>
  ({ id: `l${n++}`, name: 'x', leadDate, source: 'SMS reply', stage: 'New lead', callDate: null, payments: [], ...extra }) as Lead

describe('textsSummary', () => {
  const today = '2026-12-10'

  it('counts leads from texts in each of the last six months, ending with this one', () => {
    const s = textsSummary([lead('2026-07-01'), lead('2026-07-31'), lead('2026-12-02'), lead('2026-06-30'), lead('2026-12-01', { source: 'Website' })], today)
    expect(s.months).toEqual([
      { month: '2026-07', leads: 2 },
      { month: '2026-08', leads: 0 },
      { month: '2026-09', leads: 0 },
      { month: '2026-10', leads: 0 },
      { month: '2026-11', leads: 0 },
      { month: '2026-12', leads: 1 },
    ])
    // June is outside the six months; the website lead isn't a text.
    expect(s.leads).toBe(3)
  })

  it('compares this month with last month up to the same day, and gives the share of all leads', () => {
    const s = textsSummary([lead('2026-12-03'), lead('2026-12-09'), lead('2026-11-10'), lead('2026-11-11'), lead('2026-12-05', { source: 'Meta lead ad' })], today)
    expect(s.thisMonth).toBe(2)
    expect(s.lastMonthSoFar).toBe(1)
    expect(s.share).toBeCloseTo(2 / 3)
  })

  it('counts a lead as booked once it has a call or got past that stage, and as paid once money came in', () => {
    const s = textsSummary(
      [
        lead('2026-11-01', { stage: 'Call booked' }),
        lead('2026-11-02', { stage: 'Lost', callDate: '2026-11-05' }),
        lead('2026-11-03', { stage: 'Proposal sent' }),
        lead('2026-11-04', { stage: 'Proposal sent', payments: [{ date: '2026-11-20', amount: 500 }] }),
        lead('2026-11-05', { stage: 'Paid / started', payments: [{ date: '2026-11-21', amount: 2000 }] }),
        lead('2026-11-06', { stage: 'Contacted' }),
      ],
      today,
    )
    expect(s).toMatchObject({ leads: 6, booked: 5, paid: 2, fees: 2500 })
  })

  it('works across a new year, and with no leads at all', () => {
    const s = textsSummary([lead('2025-08-15'), lead('2026-01-02')], '2026-01-05')
    expect(s.months.map((m) => m.month)).toEqual(['2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01'])
    expect(s.leads).toBe(2)
    expect(textsSummary([], today)).toMatchObject({ leads: 0, thisMonth: 0, share: null, fees: 0 })
  })
})
