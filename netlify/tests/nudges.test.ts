import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Lead, ProgressEntry } from '../../src/lib/leads'
import { sendNudges } from '../functions/proposal-nudges'
import { nudgeAlert, nudgeEmail } from '../lib/nudge-email'
import { dueNudges, senderOf, type HistoryRow, type Member } from '../lib/nudges'

const team: Member[] = [
  { email: 'nadif@example.com', name: 'Nadif', role: 'owner' },
  { email: 'martin@example.com', name: 'Martin', role: 'marketing' },
]
const noon = (d: string) => `${d}T12:00:00Z`
const lead = (o: Partial<Lead> = {}) =>
  ({ id: 'l1', name: 'Avery Stone', leadDate: '2026-11-01', stage: 'Proposal sent', callDate: null, payments: [], quote: 18000, email: 'avery@example.com', phone: '(555) 010-2030', owner: null, updatedAt: noon('2026-12-01'), ...o }) as Lead
const moved = (by: string, to = 'Proposal sent'): HistoryRow => ({ lead_id: 'l1', changed_by: by, changes: { stage: { from: 'Call booked', to } } })

afterEach(() => vi.unstubAllGlobals())

describe('senderOf', () => {
  it('is whoever moved the lead to Proposal sent last, then the person looking after it, then the owner', () => {
    expect(senderOf(lead(), [moved('MARTIN@example.com'), moved('nadif@example.com')], team)?.name).toBe('Martin')
    expect(senderOf(lead({ owner: 'martin@example.com' }), [moved('nadif@example.com', 'Contacted')], team)?.name).toBe('Martin')
    expect(senderOf(lead(), [moved('gone@example.com')], team)?.name).toBe('Nadif')
  })
})

describe('dueNudges', () => {
  it('nudges a proposal quiet for a week, once more at two weeks, and not before a week', () => {
    expect(dueNudges([lead()], [], [], team, '2026-12-07')).toEqual([])
    expect(dueNudges([lead()], [], [], team, '2026-12-08')).toMatchObject([{ step: 1, days: 7, quietSince: '2026-12-01' }])
    expect(dueNudges([lead()], [], [], team, '2026-12-15')).toMatchObject([{ step: 2, days: 14 }])
    expect(dueNudges([lead()], [], [], team, '2026-12-30')).toMatchObject([{ step: 2, days: 29 }])
  })

  it('starts over after a new update, and leaves other stages alone', () => {
    const update = { id: 'u1', leadId: 'l1', body: 'Called, they are thinking', createdAt: noon('2026-12-05') } as ProgressEntry
    expect(dueNudges([lead()], [update], [], team, '2026-12-11')).toEqual([])
    expect(dueNudges([lead()], [update], [], team, '2026-12-12')).toMatchObject([{ step: 1, quietSince: '2026-12-05' }])
    expect(dueNudges([lead({ stage: 'Contacted' })], [], [], team, '2026-12-20')).toEqual([])
  })
})

describe('nudge messages', () => {
  const [first] = dueNudges([lead()], [], [], team, '2026-12-08')
  const [last] = dueNudges([lead({ id: 'l2', name: 'Blake Ruiz', quote: null })], [], [], team, '2026-12-16')

  it('says how long, the quote, and opens the lead', () => {
    expect(nudgeAlert(first)).toEqual({
      title: '📄 Follow up with Avery Stone',
      body: 'Proposal sent, nothing for 7 days. A quick check-in often gets it moving. Quote: $18,000.',
      url: '/?lead=l1',
      tag: 'nudge-l1-1',
    })
    expect(nudgeAlert(last).title).toBe('📄 Blake Ruiz is still quiet')
    expect(nudgeAlert(last).body).toBe('15 days since the proposal and still nothing. Follow up, or mark it lost.')
  })

  it('puts all of one person’s quiet proposals in one email, with ways to get in touch', () => {
    const one = nudgeEmail('Nadif', [first], 'https://t.example')
    expect(one.subject).toBe('📄 Time to follow up with Avery Stone')
    expect(one.text).toContain('Call: (555) 010-2030')
    expect(one.html).toContain('href="tel:5550102030"')
    expect(one.html).toContain('href="https://t.example/?lead=l1"')
    expect(nudgeEmail('Nadif', [first, last], 'https://t.example').subject).toBe('📄 2 proposals waiting to hear back')
  })
})

describe('the daily nudge', () => {
  const env = { SUPABASE_URL: 'https://db.example', SUPABASE_SECRET_KEY: 's', RESEND_API_KEY: 're', NOTIFY_FROM: 'TS9 <t@example.com>' }
  const row = { id: 'l1', name: 'Avery Stone', lead_date: '2026-11-01', stage: 'Proposal sent', payments: [], quote: 18000, email: '', phone: '', owner: null, updated_at: noon('2026-12-01') }
  let sent: { to: string[]; subject: string }[][]
  const run = (claimed: boolean) => {
    sent = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const u = String(url)
      const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 })
      if (u.includes('api.resend.com')) {
        sent.push(JSON.parse(init.body as string))
        return ok({})
      }
      if (u.includes('leads?select=*&stage=eq.Proposal%20sent')) return ok([row])
      if (u.includes('team_members')) return ok(team)
      if (u.includes('lead_history')) return ok([moved('martin@example.com')])
      if (u.includes('proposal_nudges')) return ok(claimed ? [{}] : [])
      return ok([])
    })
    return sendNudges(env, new Date('2026-12-08T14:00:00Z'))
  }

  it('emails whoever sent the proposal', async () => {
    expect(await (await run(true)).json()).toEqual({ sent: 1 })
    expect(sent[0]).toMatchObject([{ to: ['martin@example.com'], subject: '📄 Time to follow up with Avery Stone' }])
  })

  it('sends nothing for a nudge already sent', async () => {
    expect(await (await run(false)).json()).toEqual({ sent: 0 })
    expect(sent).toHaveLength(0)
  })
})
