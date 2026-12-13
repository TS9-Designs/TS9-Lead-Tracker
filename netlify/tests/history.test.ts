import { describe as group, expect, it } from 'vitest'
import { activitySummary, describe, leadNameFor, recentlyDeleted, undoPatch, type HistoryEntry } from '../../src/lib/history'
import type { Lead } from '../../src/lib/leads'
import { MARTIN } from '../../src/lib/requests'
import { nameOf } from '../../src/lib/team'

const lead = (o: Partial<Lead> = {}): Lead => ({
  id: 'L1', name: 'Avery', capturedAt: null, leadDate: '2026-12-01', source: 'Website', sizeText: '', band: 'small', type: '', location: '',
  stage: 'Proposal sent', callDate: '2026-12-16', rate: 10, payments: [{ date: '2026-12-09', amount: 2000 }], quote: null, note: '', email: '', phone: '',
  owner: null, position: null, updatedBy: null, updatedAt: null, ...o,
})
const entry = (changes: Record<string, unknown>, o: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id: 'h1', leadId: 'L1', action: 'changed', changes, changedBy: 'nadif@ts9designs.com', changedAt: '2026-12-12T15:00:00Z', ...o,
})

group('lead history', () => {
  it('says what changed in plain words', () => {
    expect(describe(entry({ stage: { from: 'Contacted', to: 'Proposal sent' }, call_date: { from: null, to: '2026-12-16' } })))
      .toBe('Nadif moved it from Contacted to Proposal sent and set the call for Wed, Dec 16')
    expect(describe(entry({ payments: { from: [], to: [{ amount: 2000, date: '2026-12-09' }] } }))).toBe('Nadif added a payment of $2,000')
    expect(describe(entry({ phone: { from: '', to: '555 0101' }, owner: { from: 'martin@x.com', to: null }, note: { from: 'a', to: 'b' } })))
      .toBe('Nadif added the phone “555 0101”, took it off martin and edited the notes')
    expect(describe(entry({}, { action: 'created', changedBy: 'Cal.com' }))).toBe('Cal.com added this lead')
    expect(describe(entry({}, { action: 'deleted', changedBy: null }))).toBe('Someone deleted this lead')
  })

  it('undoes a change by putting back what it replaced', () => {
    const e = entry({ stage: { from: 'Contacted', to: 'Proposal sent' }, rate: { from: 5, to: 10 }, call_date: { from: null, to: '2026-12-16' } })
    expect(undoPatch(e, lead())).toEqual({ stage: 'Contacted', rate: 5, callDate: null })
    // The database may give back a payment's keys in another order.
    expect(undoPatch(entry({ payments: { from: [], to: [{ amount: 2000, date: '2026-12-09' }] } }), lead())).toEqual({ payments: [] })
  })

  it("won't undo a change that something later has changed again", () => {
    expect(undoPatch(entry({ stage: { from: 'Contacted', to: 'Proposal sent' } }), lead({ stage: 'Paid / started' }))).toBeNull()
    expect(undoPatch(entry({}, { action: 'deleted' }), lead())).toBeNull()
    expect(undoPatch(entry({ stage: { from: 'Contacted', to: 'Proposal sent' } }), undefined)).toBeNull()
  })

  it('lists leads deleted in the last 30 days that are still gone', () => {
    const row = { id: 'L2', name: 'Gone Gary', lead_date: '2026-11-01', stage: 'Contacted', payments: [], rate: 5 }
    const history = [
      entry({ lead: row, updates: [{ id: 'u1', lead_id: 'L2', body: 'Called', author: null, created_at: '2026-11-02T00:00:00Z' }], requests: [{ id: 'r1', lead_id: 'L2', from_email: 'a@x.com', to_email: 'b@x.com', body: 'Paid?', created_at: '2026-11-02T00:00:00Z', done_at: null, done_by: null }] }, { id: 'd1', leadId: 'L2', action: 'deleted' }),
      entry({ lead: { ...row, id: 'L3' } }, { id: 'd2', leadId: 'L3', action: 'deleted', changedAt: '2026-10-01T00:00:00Z' }),
      entry({ lead: { ...row, id: 'L1' } }, { id: 'd3', leadId: 'L1', action: 'deleted' }),
    ]
    const gone = recentlyDeleted(history, [lead()], new Date('2026-12-13T00:00:00Z'))
    expect(gone.map((d) => [d.lead.name, d.updates.length, d.requests.length])).toEqual([['Gone Gary', 1, 1]])
  })

  it('sums up what each person did, busiest first', () => {
    const nadif = { changedBy: 'nadif@ts9designs.com' }
    const summary = activitySummary([
      entry({ stage: { from: 'Contacted', to: 'Proposal sent' } }, { ...nadif, id: 'a' }),
      entry({ stage: { from: 'Contacted', to: 'Proposal sent' } }, { ...nadif, id: 'b' }),
      entry({ stage: { from: 'Proposal sent', to: 'Paid / started' }, payments: { from: [], to: [{ date: '2026-12-12', amount: 4000 }] } }, { ...nadif, id: 'c' }),
      entry({ payments: { from: [{ date: '2026-12-01', amount: 100 }], to: [{ amount: 100, date: '2026-12-01' }, { date: '2026-12-12', amount: 500 }] } }, { ...nadif, id: 'd' }),
      entry({ phone: { from: '', to: '555' } }, { ...nadif, id: 'e' }),
      entry({}, { id: 'f', action: 'created', changedBy: 'Cal.com' }),
      entry({}, { id: 'g', action: 'deleted', changedBy: 'martin@x.com' }),
    ])
    expect(summary).toEqual([
      { who: 'Nadif', text: 'Nadif moved 2 leads to Proposal sent, moved 1 lead to Paid / started, added 2 payments worth $4,500 and made 1 other edit.' },
      { who: 'Cal.com', text: 'Cal.com added 1 lead.' },
      { who: 'Martin', text: 'Martin deleted 1 lead.' },
    ])
  })

  it('names the lead in the feed, even after it was deleted', () => {
    const gone = entry({ lead: { id: 'L9', name: 'Gone Gary' } }, { leadId: 'L9', action: 'deleted' })
    expect(leadNameFor(entry({}, { leadId: 'L1' }), [lead()], [])).toBe('Avery')
    expect(leadNameFor(entry({}, { leadId: 'L9' }), [], [gone])).toBe('Gone Gary')
    expect(leadNameFor(entry({}, { leadId: 'L8' }), [], [])).toBe('A deleted lead')
  })

  it('uses the name people chose, else the one the tracker knows them by', () => {
    expect(nameOf(MARTIN)).toBe('Martin')
    expect(nameOf('nadif@ts9designs.com')).toBe('nadif')
    expect(nameOf('Nadif@TS9designs.com', { 'nadif@ts9designs.com': 'Nadif H.' })).toBe('Nadif H.')
    expect(nameOf(MARTIN, { [MARTIN]: '  ' })).toBe('Martin')
    const names = { 'nadif@ts9designs.com': 'Nadif' }
    expect(describe(entry({ owner: { from: null, to: MARTIN } }), names)).toBe('Nadif gave it to Martin')
    expect(activitySummary([entry({}, { action: 'created' })], names)[0].text).toBe('Nadif added 1 lead.')
  })
})
