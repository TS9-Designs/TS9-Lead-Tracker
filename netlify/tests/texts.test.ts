import { describe, expect, it } from 'vitest'
import type { Lead } from '../../src/lib/leads'
import { creditsLeft, sendWeeks, textsSummary } from '../../src/lib/texts'
import { scheduledTexts, sentTexts } from '../functions/mailchimp-summary'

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

// Midday sends, so the tests read the same in any time zone.
const sent = (ymd: string, texts: number) => ({ sentAt: `${ymd}T12:00:00Z`, texts })

describe('sentTexts', () => {
  it('keeps the campaigns that went out lately, newest first, and leaves out drafts and scheduled ones', () => {
    const now = Date.parse('2026-12-17T12:00:00Z')
    const reply = {
      sms_campaigns: [
        { status: 'sent', send_time: '2026-12-01T12:00:00Z', recipient_count: 10 },
        { status: 'save', send_time: null, recipient_count: 5 },
        { status: 'scheduled', send_time: '2026-12-20T12:00:00Z', recipient_count: 5 },
        { status: 'sent', send_time: '2026-12-15T12:00:00Z', recipient_count: 30 },
        { status: 'sent', send_time: '2026-08-01T12:00:00Z', recipient_count: 99 },
      ],
    }
    expect(sentTexts(reply, now)).toEqual([sent('2026-12-15', 30), sent('2026-12-01', 10)])
  })
})

describe('sendWeeks', () => {
  it('adds up texts and sends for each of the last eight weeks, ending with the last seven days', () => {
    const now = new Date('2026-12-17T18:00:00Z')
    const weeks = sendWeeks([sent('2026-12-16', 30), sent('2026-12-12', 20), sent('2026-12-09', 50), sent('2026-10-01', 7)], now)
    expect(weeks).toHaveLength(8)
    expect(weeks[7]).toMatchObject({ texts: 50, sends: 2 })
    expect(weeks[6]).toMatchObject({ texts: 50, sends: 1 })
    expect(weeks.slice(0, 6).every((w) => w.texts === 0)).toBe(true)
  })
})

describe('creditsLeft', () => {
  const sends = [sent('2026-12-16', 300), sent('2026-12-05', 200), sent('2026-12-04', 1000), sent('2026-11-20', 50)]

  it('takes the texts sent since the plan renewed off the monthly credits', () => {
    expect(creditsLeft(sends, { credits: 2000, renewDay: 5 }, '2026-12-17')).toEqual({ used: 500, left: 1500, since: '2026-12-05', renews: '2027-01-05' })
  })

  it('goes back to last month before this month’s renewal day', () => {
    expect(creditsLeft(sends, { credits: 2000, renewDay: 20 }, '2026-12-17')).toMatchObject({ used: 1550, since: '2026-11-20', renews: '2026-12-20' })
  })

  it('never goes below zero, and a plan renewing on the 31st renews on the last day of short months', () => {
    expect(creditsLeft(sends, { credits: 100, renewDay: 31 }, '2026-12-17')).toMatchObject({ left: 0, since: '2026-11-30', renews: '2026-12-31' })
  })
})

describe('scheduledTexts', () => {
  it('lists texts with a send time still to come, soonest first, but not drafts or cancelled ones', () => {
    const now = Date.parse('2026-12-17T12:00:00Z')
    const reply = {
      sms_campaigns: [
        { name: 'New year', status: 'scheduled', send_time: '2026-12-31T15:00:00Z', recipient_count: 300 },
        { name: 'Old', status: 'sent', send_time: '2026-12-15T12:00:00Z', recipient_count: 30 },
        { name: 'Dropped', status: 'canceled', send_time: '2026-12-20T12:00:00Z', recipient_count: 5 },
        { status: 'pending', send_time: '2026-12-19T12:00:00Z', recipient_count: 40 },
      ],
    }
    expect(scheduledTexts(reply, now)).toEqual([
      { name: 'Text', sendAt: '2026-12-19T12:00:00Z', recipients: 40 },
      { name: 'New year', sendAt: '2026-12-31T15:00:00Z', recipients: 300 },
    ])
  })
})
