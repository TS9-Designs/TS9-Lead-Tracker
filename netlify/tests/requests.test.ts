import { describe, expect, it } from 'vitest'
import type { Lead } from '../../src/lib/leads'
import { MARTIN, NADIF, attentionFor, type LeadRequest } from '../../src/lib/requests'

const lead = (o: Partial<Lead> = {}): Lead => ({
  id: 'l1', name: 'Razvan', capturedAt: null, leadDate: '2026-12-01', source: 'Meta lead ad', sizeText: '5000', band: 'big',
  type: '', location: '', stage: 'New lead', callDate: null, rate: 5, payments: [], note: '',
  email: '', phone: '', owner: null, position: null, updatedBy: null, updatedAt: null, ...o,
})
const req = (o: Partial<LeadRequest> = {}): LeadRequest => ({
  id: 'r1', leadId: 'l1', from: MARTIN, to: NADIF, body: 'How much did they pay?', createdAt: '2026-12-07T10:00:00Z', doneAt: null, doneBy: null, ...o,
})
const now = Date.parse('2026-12-08T10:00:00Z')

describe('what needs each person', () => {
  it('shows an open request to the person it was sent to, not the sender', () => {
    const l = [lead({ stage: 'Contacted', leadDate: '2026-12-08' })]
    expect(attentionFor(NADIF, l, [], [req()], now).map((i) => i.kind)).toEqual(['request'])
    expect(attentionFor(MARTIN, l, [], [req()], now)).toEqual([])
  })
  it('drops a request once it is marked done', () => {
    const l = [lead({ stage: 'Contacted', leadDate: '2026-12-08' })]
    expect(attentionFor(NADIF, l, [], [req({ doneAt: '2026-12-08T09:00:00Z' })], now)).toEqual([])
  })
  it('asks Nadif for the amount on a started project with no payment', () => {
    const l = [lead({ stage: 'Paid / started' })]
    expect(attentionFor(NADIF, l, [], [], now).map((i) => i.kind)).toEqual(['payment'])
    expect(attentionFor(MARTIN, l, [], [], now)).toEqual([])
    expect(attentionFor(NADIF, [lead({ stage: 'Paid / started', payments: [{ date: '2026-12-06', amount: 900 }] })], [], [], now)).toEqual([])
  })
  it('gives quiet leads to their owner, or to Martin when nobody owns them', () => {
    const quiet = lead({ stage: 'New lead', leadDate: '2026-11-20' })
    expect(attentionFor(MARTIN, [quiet], [], [], now).length).toBe(1)
    expect(attentionFor(NADIF, [quiet], [], [], now).length).toBe(0)
    expect(attentionFor(NADIF, [{ ...quiet, owner: NADIF }], [], [], now).length).toBe(1)
    expect(attentionFor(MARTIN, [{ ...quiet, owner: NADIF }], [], [], now).length).toBe(0)
  })
})
