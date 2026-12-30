import { describe, expect, it } from 'vitest'
import type { HistoryEntry } from '../../src/lib/history'
import type { Lead } from '../../src/lib/leads'
import { newMoney, noticesFor, unreadCount } from '../../src/lib/notifications'
import type { LeadRequest } from '../../src/lib/requests'

const ME = 'martin@x.com'
const NADIF = 'nadif@x.com'
const now = Date.parse('2026-12-14T12:00:00Z')

const lead = (id: string, name: string) => ({ id, name }) as Lead
const leads = [lead('a', 'Avery'), lead('b', 'Blake')]
const req = (o: Partial<LeadRequest>): LeadRequest => ({
  id: 'r1', leadId: 'a', from: NADIF, to: ME, body: 'Can you call them?', createdAt: '2026-12-14T10:00:00Z', doneAt: null, doneBy: null, ...o,
})
const pay = (id: string, from: number[], to: number[], o: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id, leadId: 'b', action: 'changed', changedBy: NADIF, changedAt: '2026-12-14T11:00:00Z',
  changes: { payments: { from: from.map((amount) => ({ date: '2026-12-14', amount })), to: to.map((amount) => ({ date: '2026-12-14', amount })) } },
  ...o,
})

describe('notifications', () => {
  it('lists what others asked me, my requests they did, and payments they logged, newest first', () => {
    const list = noticesFor(ME, leads, [
      req({}),
      req({ id: 'r2', from: ME, to: NADIF, body: 'What did they pay?', doneAt: '2026-12-14T11:30:00Z', doneBy: NADIF }),
    ], [pay('h1', [1000], [1000, 2500])], now)
    expect(list.map((n) => [n.kind, n.leadName, n.amount ?? n.body])).toEqual([
      ['done', 'Avery', 'What did they pay?'],
      ['payment', 'Blake', 2500],
      ['request', 'Avery', 'Can you call them?'],
    ])
  })

  it('leaves out what I did myself, requests between others, old news and deleted leads', () => {
    expect(noticesFor(ME, leads, [
      req({ from: ME, to: ME }),
      req({ id: 'r2', from: NADIF, to: 'other@x.com' }),
      req({ id: 'r3', from: ME, doneAt: '2026-12-14T11:00:00Z', doneBy: ME }),
      req({ id: 'r4', createdAt: '2026-10-01T10:00:00Z' }),
      req({ id: 'r5', leadId: 'gone' }),
    ], [pay('h1', [], [500], { changedBy: 'Martin@X.com' })], now)).toEqual([])
  })

  it('only counts money added, not a payment removed or the list reordered', () => {
    expect(noticesFor(ME, leads, [], [pay('h1', [500, 700], [700, 500]), pay('h2', [500], [])], now)).toEqual([])
  })

  it('does not count a payment again when it is taken away and put back, or lowered and raised again', () => {
    const at = (h: number) => `2026-12-14T1${h}:00:00Z`
    const list = noticesFor(ME, leads, [], [
      pay('h1', [], [2500], { changedAt: at(0) }),
      pay('h2', [2500], [], { changedAt: at(1) }),
      pay('h3', [], [2500], { changedAt: at(2) }),
      pay('h4', [2500], [250], { changedAt: at(3) }),
      pay('h5', [250], [2500], { changedAt: at(4) }),
    ], now)
    expect(list.map((n) => [n.id, n.amount])).toEqual([['payment-h1', 2500]])
  })

  it('still counts a real payment that comes in after one was corrected down', () => {
    expect(newMoney([5000], 500, [{ date: '', amount: 500 }, { date: '', amount: 2000 }])).toEqual({ amount: 2000, seen: [5000, 500, 2000] })
    expect(newMoney([1000], 1000, [{ date: '', amount: 1000 }, { date: '', amount: 1000 }])).toEqual({ amount: 1000, seen: [1000, 1000] })
    expect(newMoney([1000], 1000, [{ date: '', amount: 1000 }, { date: '', amount: 0 }])).toEqual({ amount: 0, seen: [1000] })
  })

  it('counts as new only what came in after the list was last opened', () => {
    const list = noticesFor(ME, leads, [req({})], [pay('h1', [], [100])], now)
    expect(unreadCount(list, '2026-12-14T10:30:00.000000+00:00')).toBe(1)
    expect(unreadCount(list, '2026-12-14T09:00:00Z')).toBe(2)
    expect(unreadCount(list, null)).toBe(0)
  })

  it('tells the person earning the bonus when someone else pays some of it, and nobody else', () => {
    const payout = { id: 'p1', amount: 500, paidOn: '2026-12-14', note: 'November bonus', paidBy: NADIF, createdAt: '2026-12-14T11:45:00Z' }
    const mine = noticesFor(ME, leads, [], [], now, [payout], 'marketing')
    expect(mine).toEqual([{ id: 'payout-p1', at: payout.createdAt, leadId: '', leadName: '', kind: 'payout', from: NADIF, body: 'November bonus', amount: 500 }])
    expect(noticesFor(ME, leads, [], [], now, [payout], null)).toEqual([])
    expect(noticesFor(NADIF, leads, [], [], now, [payout], 'owner')).toEqual([])
  })

  it('tells the owner when the person earning the bonus records a payout they got', () => {
    const payout = { id: 'p2', amount: 300, paidOn: '2026-12-10', note: 'Rest of November', paidBy: ME, createdAt: '2026-12-14T11:50:00Z' }
    const theirs = noticesFor(NADIF, leads, [], [], now, [payout], 'owner')
    expect(theirs).toEqual([{ id: 'payout-p2', at: payout.createdAt, leadId: '', leadName: '', kind: 'payout-recorded', from: ME, body: 'Rest of November', amount: 300 }])
    expect(noticesFor(ME, leads, [], [], now, [payout], 'marketing')).toEqual([])
    expect(noticesFor('sam@x.com', leads, [], [], now, [payout], null)).toEqual([])
  })
})
