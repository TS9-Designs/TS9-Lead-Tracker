import { describe, expect, it } from 'vitest'
import { openingMonth } from '../../src/lib/leads'

describe('the month the Leads page opens on', () => {
  it('is the latest month with leads, calls or payments', () => {
    expect(openingMonth(['2026-10', '2026-12'], '2026-12')).toBe('2026-12')
    // Early in a month nobody has added a lead to yet.
    expect(openingMonth(['2026-11', '2026-12'], '2027-01')).toBe('2026-12')
    expect(openingMonth([], '2026-12')).toBe('2026-12')
  })

  it('is never a month still to come, such as one with only a call booked in it', () => {
    expect(openingMonth(['2026-11', '2026-12', '2027-01'], '2026-12')).toBe('2026-12')
    expect(openingMonth(['2027-01'], '2026-12')).toBe('2026-12')
  })
})
