import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Lead, ProgressEntry } from '../../src/lib/leads'
import { sendCalls } from '../functions/morning-calls'
import { callsAlert, callsEmail } from '../lib/call-email'
import { takerOf, todaysCalls } from '../lib/calls'
import type { Member } from '../lib/nudges'

const team: Member[] = [
  { email: 'nadif@example.com', name: 'Nadif', role: 'owner' },
  { email: 'martin@example.com', name: 'Martin', role: 'marketing' },
]
const TODAY = '2026-12-22'
const DAY = 'Tue 22 Dec'
const lead = (o: Partial<Lead> = {}) =>
  ({ id: 'l1', name: 'Avery Stone', stage: 'Call booked', callDate: TODAY, type: 'Kitchen remodel', sizeText: '1,200 sq ft', location: 'Springfield', quote: null, phone: '(555) 010-2030', owner: null, ...o }) as Lead
let n = 0
const update = (body: string, at: string, leadId = 'l1') => ({ id: `u${++n}`, leadId, body, author: null, createdAt: at }) as ProgressEntry

afterEach(() => vi.unstubAllGlobals())

describe('todaysCalls', () => {
  it('lists today’s calls, earliest first, with the time and note from Cal.com and the latest update', () => {
    const calls = todaysCalls(
      [lead(), lead({ id: 'l2', name: 'Blake Rivers', quote: 22000 }), lead({ id: 'l3', name: 'Casey Moore' })],
      [
        update('Call booked on Cal.com for Tue 22 Dec, 2:00 pm ET. Their note: "Island and new cabinets"', '2026-12-18T10:00:00Z'),
        update('Sent photos of the space', '2026-12-17T10:00:00Z'),
        update('Call booked on Cal.com for Mon 21 Dec, 9:00 am ET.', '2026-12-15T10:00:00Z', 'l2'),
        update('Call moved on Cal.com to Tue 22 Dec, 10:30 am ET.', '2026-12-16T10:00:00Z', 'l2'),
      ],
      team,
      TODAY,
      DAY,
    )
    expect(calls.map((c) => [c.lead.name, c.time, c.theirNote, c.latest?.body ?? null, c.to.name])).toEqual([
      ['Blake Rivers', '10:30 am', null, null, 'Nadif'],
      ['Avery Stone', '2:00 pm', 'Island and new cabinets', 'Sent photos of the space', 'Nadif'],
      ['Casey Moore', null, null, null, 'Nadif'],
    ])
  })

  it('leaves out other days and lost leads, and ignores a booking for another day', () => {
    expect(todaysCalls([lead({ callDate: '2026-12-23' }), lead({ id: 'l2', stage: 'Lost' })], [], team, TODAY, DAY)).toEqual([])
    const [c] = todaysCalls([lead()], [update('Call booked on Cal.com for Mon 21 Dec, 9:00 am ET.', '2026-12-15T10:00:00Z')], team, TODAY, DAY)
    expect(c.time).toBeNull()
  })

  it('goes to the person looking after the lead, else the owner', () => {
    expect(takerOf(lead({ owner: 'MARTIN@example.com' }), team)?.name).toBe('Martin')
    expect(takerOf(lead({ owner: 'gone@example.com' }), team)?.name).toBe('Nadif')
    expect(takerOf(lead(), [])).toBeNull()
  })
})

describe('the call email and alert', () => {
  const [avery, blake] = todaysCalls(
    [lead({ quote: 18000 }), lead({ id: 'l2', name: 'Blake <Rivers>', phone: '' })],
    [update('Call booked on Cal.com for Tue 22 Dec, 9:00 am ET.', '2026-12-18T10:00:00Z'), update('Wants a quote by Friday', '2026-12-19T10:00:00Z')],
    team,
    TODAY,
    DAY,
  )

  it('has what is needed to go into each call prepared', () => {
    const one = callsEmail('Nadif', [avery], 'https://t.example')
    expect(one.subject).toBe('📞 Your call with Avery Stone today')
    expect(one.text).toContain('9:00 am: Avery Stone')
    expect(one.text).toContain('Kitchen remodel · 1,200 sq ft · Springfield')
    expect(one.text).toContain('Latest: Wants a quote by Friday')
    expect(one.text).toContain('Quoted: $18,000')
    expect(one.html).toContain('href="tel:5550102030"')
    expect(one.html).toContain('href="https://t.example/?lead=l1"')
    const two = callsEmail('Nadif', [avery, blake], 'https://t.example')
    expect(two.subject).toBe('📞 Your 2 calls today')
    expect(two.html).toContain('Blake &#60;Rivers&#62;')
    expect(two.text).toContain('Time not set: Blake <Rivers>')
  })

  it('sums up the day in one alert', () => {
    expect(callsAlert([avery])).toEqual({ title: '📞 Call with Avery Stone today', body: 'At 9:00 am. Kitchen remodel · 1,200 sq ft · Springfield', url: '/?lead=l1', tag: `calls-${TODAY}` })
    expect(callsAlert([avery, blake])).toMatchObject({ title: '📞 2 calls today', body: '9:00 am Avery Stone, Blake <Rivers>', url: '/' })
  })
})

describe('the morning reminder', () => {
  const env = { SUPABASE_URL: 'https://db.example', SUPABASE_SECRET_KEY: 's', RESEND_API_KEY: 're', NOTIFY_FROM: 'TS9 <t@example.com>' }
  const row = (id: string, owner: string | null) => ({ id, name: `Lead ${id}`, lead_date: '2026-12-01', stage: 'Call booked', call_date: TODAY, payments: [], owner })
  let sent: { to: string[]; subject: string }[][]
  let asked: string[]
  const run = (rows: unknown[]) => {
    sent = []
    asked = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const u = String(url)
      asked.push(u)
      const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 })
      if (u.includes('api.resend.com')) {
        sent.push(JSON.parse(init.body as string))
        return ok({})
      }
      if (u.includes('leads?select=*')) return ok(rows)
      if (u.includes('team_members')) return ok(team)
      return ok([])
    })
    // 8am in New York.
    return sendCalls(env, new Date('2026-12-22T13:00:00Z'))
  }

  it('emails each person their own calls, once', async () => {
    expect(await (await run([row('a', null), row('b', 'martin@example.com'), row('c', null)])).json()).toEqual({ sent: 3 })
    expect(asked.some((u) => u.includes(`call_date=eq.${TODAY}`))).toBe(true)
    expect(sent).toHaveLength(1)
    expect(sent[0].map((e) => [e.to[0], e.subject])).toEqual([
      ['nadif@example.com', '📞 Your 2 calls today'],
      ['martin@example.com', '📞 Your call with Lead b today'],
    ])
  })

  it('sends nothing on a day with no calls', async () => {
    expect(await (await run([])).json()).toEqual({ sent: 0 })
    expect(sent).toHaveLength(0)
  })
})
