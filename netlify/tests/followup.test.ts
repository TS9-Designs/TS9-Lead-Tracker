import { describe, expect, it } from 'vitest'
import { followUpOf, needsFollowUp, type Lead, type ProgressEntry } from '../../src/lib/leads'

const lead = (o: Partial<Lead> = {}): Lead => ({
  id: 'l1', name: 'Test', capturedAt: null, leadDate: '2026-12-01', source: 'Meta lead ad', sizeText: '5000', band: 'big',
  type: '', location: '', stage: 'New lead', callDate: null, rate: 5, payments: [], quote: null, note: '',
  email: '', phone: '', owner: null, position: null, updatedBy: null, updatedAt: null, ...o,
})
const entry = (createdAt: string, leadId = 'l1'): ProgressEntry => ({ id: createdAt, leadId, body: 'x', author: null, createdAt })
const noon = (d: string) => `${d}T12:00:00`

describe('who needs a follow-up', () => {
  const today = '2026-12-07'

  it('flags a new lead after 3 quiet days, not before', () => {
    expect(followUpOf(lead({ leadDate: '2026-12-04' }), [], today)?.days).toBe(3)
    expect(followUpOf(lead({ leadDate: '2026-12-05' }), [], today)).toBeNull()
  })

  it('counts a progress line or edit as activity', () => {
    expect(followUpOf(lead({ leadDate: '2026-12-01' }), [entry(noon('2026-12-06'))], today)).toBeNull()
    expect(followUpOf(lead({ leadDate: '2026-12-01', updatedAt: noon('2026-12-06') }), [], today)).toBeNull()
  })

  it('flags a contacted lead after 3 quiet days', () => {
    expect(followUpOf(lead({ stage: 'Contacted', leadDate: '2026-12-01', updatedAt: noon('2026-12-03') }), [], today)?.days).toBe(4)
  })

  it('flags a proposal after 7 days, not 6', () => {
    expect(followUpOf(lead({ stage: 'Proposal sent', leadDate: '2026-11-20', updatedAt: noon('2026-11-30') }), [], today)?.days).toBe(7)
    expect(followUpOf(lead({ stage: 'Proposal sent', leadDate: '2026-11-20', updatedAt: noon('2026-12-01') }), [], today)).toBeNull()
  })

  it('flags a past call with nothing logged since, but not a future call', () => {
    const booked = lead({ stage: 'Call booked', callDate: '2026-12-05', updatedAt: noon('2026-12-03') })
    expect(followUpOf(booked, [entry(noon('2026-12-03'))], today)?.days).toBe(2)
    expect(followUpOf({ ...booked, callDate: '2026-12-09' }, [], today)).toBeNull()
  })

  it('stops flagging a call once something is logged on or after the call day', () => {
    const booked = lead({ stage: 'Call booked', callDate: '2026-12-05' })
    expect(followUpOf(booked, [entry(noon('2026-12-05'))], today)).toBeNull()
  })

  it('does not treat the Cal.com booking line or a plain edit as a post-call note', () => {
    const booked = lead({ stage: 'Call booked', callDate: '2026-12-04', updatedAt: noon('2026-12-07') })
    const bookingLine: ProgressEntry = { ...entry(noon('2026-12-07')), body: 'Discovery call booked on Cal.com for 4 Dec.' }
    expect(followUpOf(booked, [bookingLine], today)?.days).toBe(3)
  })

  it('never flags paid or lost leads', () => {
    expect(followUpOf(lead({ stage: 'Paid / started', leadDate: '2026-10-01' }), [], today)).toBeNull()
    expect(followUpOf(lead({ stage: 'Lost', leadDate: '2026-10-01' }), [], today)).toBeNull()
  })

  it('lists the longest waiting first', () => {
    const a = lead({ id: 'a', leadDate: '2026-12-03' })
    const b = lead({ id: 'b', leadDate: '2026-11-20' })
    expect(needsFollowUp([a, b], [], today).map((x) => x.lead.id)).toEqual(['b', 'a'])
  })
})

import { lastSeenLabel } from '../../src/lib/leads'

describe('last seen label', () => {
  const now = new Date('2026-12-07T12:00:00Z').getTime()
  const ago = (mins: number) => new Date(now - mins * 60000).toISOString()
  it.each([
    [2, 'Here now'],
    [30, 'Last here 30 minutes ago'],
    [60, 'Last here 1 hour ago'],
    [150, 'Last here 2 hours ago'],
    [60 * 24, 'Last here yesterday'],
    [60 * 24 * 3, 'Last here 3 days ago'],
  ])('%i minutes ago', (mins, label) => expect(lastSeenLabel(ago(mins), now)).toBe(label))
})
