import { describe, expect, it } from 'vitest'
import { forwardTo, type Lead } from '../../src/lib/leads'

const lead = (o: Partial<Lead> = {}): Lead => ({
  id: 'l1', name: 'Test', capturedAt: null, leadDate: '2026-12-01', source: 'Meta lead ad', sizeText: '5000', band: 'big',
  type: '', location: '', stage: 'New lead', callDate: null, rate: 5, payments: [], quote: null, note: '',
  email: '', phone: '', owner: null, position: null, updatedBy: null, updatedAt: null, ...o,
})

describe('quick updates move a lead forward only', () => {
  it('moves a new lead to Contacted', () => {
    expect(forwardTo(lead(), 'Contacted')).toEqual({ stage: 'Contacted' })
  })

  it('leaves a lead that is already there or further along', () => {
    expect(forwardTo(lead({ stage: 'Contacted' }), 'Contacted')).toBeNull()
    expect(forwardTo(lead({ stage: 'Proposal sent' }), 'Contacted')).toBeNull()
    expect(forwardTo(lead({ stage: 'Paid / started' }), 'Call booked')).toBeNull()
  })

  it('never brings a lead back from Lost', () => {
    expect(forwardTo(lead({ stage: 'Lost' }), 'Contacted')).toBeNull()
  })

  it('dates a newly booked call today, as choosing the stage does', () => {
    expect(forwardTo(lead({ stage: 'Contacted' }), 'Call booked')).toMatchObject({ stage: 'Call booked', callDate: expect.any(String) })
    expect(forwardTo(lead({ stage: 'Contacted', callDate: '2026-12-20' }), 'Call booked')).toEqual({ stage: 'Call booked' })
  })
})
