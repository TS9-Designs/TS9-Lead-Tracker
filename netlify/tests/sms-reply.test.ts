import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleSmsReply } from '../functions/sms-reply'
import { isStop, matchReply, threadIdFrom, type LeadStub } from '../lib/server'
import { candidatesOf, replyNote, waiting, type SmsReply } from '../../src/lib/replies'
import type { Lead } from '../../src/lib/leads'

const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test', INTAKE_SECRET: 'intakesecret' }
const THREAD = 'a'.repeat(32)
const stub = (id: string, name: string): LeadStub => ({ id, name, stage: 'Contacted', call_date: null, lead_date: '2026-12-01' })

type Row = Record<string, unknown>
let leads: LeadStub[]
let replies: Row[]
let updates: Row[]

beforeEach(() => {
  leads = [stub('L1', 'Pat Example'), stub('L2', 'Sam Sample'), stub('L3', 'Alex Twin'), stub('L4', 'Alex Twin')]
  replies = []
  updates = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET'
    const body = init.body ? (JSON.parse(init.body as string) as Row) : undefined
    const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 })
    if (url.includes('/rest/v1/leads?select')) return ok(leads)
    if (url.includes('/rest/v1/sms_replies') && method === 'GET') {
      const key = /dedupe_key=eq\.(\w+)/.exec(url)?.[1]
      if (key) return ok(replies.filter((r) => r.dedupe_key === key).map((r) => ({ id: r.id })))
      const t = /thread_id=eq\.(\w+)/.exec(url)?.[1]
      return ok(replies.filter((r) => r.thread_id === t && r.lead_id).map((r) => ({ lead_id: r.lead_id })))
    }
    if (url.includes('/rest/v1/sms_replies') && method === 'POST') {
      const row = { id: `R${replies.length}`, ...body }
      replies.push(row)
      return ok([row])
    }
    if (url.includes('/rest/v1/lead_updates') && method === 'POST') {
      updates.push(body ?? {})
      return ok([body])
    }
    return ok([])
  })
})
afterEach(() => vi.unstubAllGlobals())

const post = (body: unknown, secret = env.INTAKE_SECRET) =>
  handleSmsReply(new Request('https://t/api/sms-reply', { method: 'POST', headers: { 'x-intake-secret': secret }, body: JSON.stringify(body) }), env)

describe('reading the alert', () => {
  it('takes the conversation id from a direct inbox link', () => {
    expect(threadIdFrom(`https://us22.admin.mailchimp.com/audience/inbox?id=61&thread_id=${THREAD}`)).toBe(THREAD)
  })
  it('takes it from inside a click-tracking link', () => {
    const inner = `https://us22.admin.mailchimp.com/audience/inbox?id=61&thread_id=${THREAD}`
    const wrapped = `https://click.mailchimp.com/track?u=1&p=${Buffer.from(inner).toString('base64')}`
    expect(threadIdFrom(wrapped)).toBe(THREAD)
  })
  it('gives nothing for a link without one', () => {
    expect(threadIdFrom('https://example.com')).toBeNull()
    expect(threadIdFrom('not a link')).toBeNull()
  })
  it('spots opt-outs but not sentences that merely contain the word', () => {
    expect(isStop('STOP')).toBe(true)
    expect(isStop(' stop. ')).toBe(true)
    expect(isStop('Unsubscribe')).toBe(true)
    expect(isStop("please don't stop the project")).toBe(false)
    expect(isStop('ok')).toBe(false)
  })
})

describe('finding the lead', () => {
  it('keeps a conversation on the lead it was already tied to', () => {
    expect(matchReply(leads, 'Somebody Else', 'L2')).toMatchObject({ match: 'thread', lead: { id: 'L2' } })
  })
  it('finds one lead by name, ignoring case and accents', () => {
    expect(matchReply(leads, 'pat EXAMPLE', null)).toMatchObject({ match: 'name', lead: { id: 'L1' } })
  })
  it('leaves two leads with the same name for a person to place', () => {
    const r = matchReply(leads, 'Alex Twin', null)
    expect(r.match).toBe('ambiguous')
    expect(r.lead).toBeNull()
    expect(r.candidates.map((c) => c.id).sort()).toEqual(['L3', 'L4'])
  })
  it('does not guess when the name is unknown or blank', () => {
    expect(matchReply(leads, 'Nobody Here', null).match).toBe('none')
    expect(matchReply(leads, '', null).match).toBe('none')
  })
  it('treats a partial name that fits several leads as ambiguous, not as the newest one', () => {
    const more = [stub('A', 'Jo K Lee'), stub('B', 'Jo Lee Smith')]
    expect(matchReply(more, 'Jo Lee', null).match).toBe('ambiguous')
  })
  it('finds a lead whose saved name has a middle initial', () => {
    expect(matchReply([stub('A', 'Jo K Lee')], 'Jo Lee', null)).toMatchObject({ match: 'name', lead: { id: 'A' } })
  })
})

describe('the reply endpoint', () => {
  it('refuses a wrong secret and other methods', async () => {
    expect((await post({ name: 'Pat Example', body: 'hi' }, 'nope')).status).toBe(401)
    expect((await handleSmsReply(new Request('https://t', { method: 'GET' }), env)).status).toBe(405)
  })
  it('needs the text of the reply', async () => {
    expect((await post({ name: 'Pat Example' })).status).toBe(400)
  })
  it('saves a reply, ties it to the lead and notes it in progress', async () => {
    const res = await post({ name: 'Pat Example', body: '123 Main St, 2000 sq ft', link: `https://x/inbox?thread_id=${THREAD}` })
    expect(await res.json()).toMatchObject({ added: true, match: 'name' })
    expect(replies[0]).toMatchObject({ lead_id: 'L1', thread_id: THREAD, match: 'name', is_stop: false })
    expect(updates[0]).toMatchObject({ lead_id: 'L1', author: 'Mailchimp', body: 'Replied by text: "123 Main St, 2000 sq ft"' })
  })
  it('ignores the same alert arriving twice', async () => {
    const msg = { name: 'Pat Example', body: 'ok', receivedAt: '2026-12-23T18:58:10Z' }
    await post(msg)
    expect(await (await post(msg)).json()).toEqual({ duplicate: true })
    expect(replies).toHaveLength(1)
    expect(updates).toHaveLength(1)
  })
  it('follows the conversation once it is tied to a lead, whatever name the alert shows', async () => {
    replies.push({ id: 'old', thread_id: THREAD, lead_id: 'L2' })
    await post({ name: '555-0100', body: 'Yes that works', threadId: THREAD })
    expect(replies[1]).toMatchObject({ lead_id: 'L2', match: 'thread' })
  })
  it('keeps an ambiguous reply in the queue without touching any lead', async () => {
    await post({ name: 'Alex Twin', body: 'Hello' })
    expect(replies[0]).toMatchObject({ lead_id: null, match: 'ambiguous', candidate_ids: ['L3', 'L4'] })
    expect(updates).toHaveLength(0)
  })
  it('marks STOP and notes the opt-out', async () => {
    await post({ name: 'Sam Sample', body: 'STOP' })
    expect(replies[0]).toMatchObject({ is_stop: true, lead_id: 'L2' })
    expect(updates[0].body).toBe('Texted STOP, so no more texts.')
  })
  it('shortens a very long reply in the note, not in the queue', async () => {
    const long = 'x'.repeat(400)
    await post({ name: 'Pat Example', body: long })
    expect(replies[0].body).toBe(long)
    expect((updates[0].body as string).length).toBeLessThan(230)
  })
})

describe('the queue', () => {
  const reply = (over: Partial<SmsReply>): SmsReply => ({
    id: 'r', receivedAt: '2026-12-23T12:00:00Z', contactName: '', body: 'hi', threadId: null, leadId: null, match: 'none', candidateIds: [], isStop: false, handledAt: null, handledBy: null, ...over,
  })
  it('lists what is waiting, oldest first', () => {
    const list = [reply({ id: 'b', receivedAt: '2026-12-23T15:00:00Z' }), reply({ id: 'a', receivedAt: '2026-12-22T15:00:00Z' }), reply({ id: 'c', handledAt: '2026-12-23T16:00:00Z' })]
    expect(waiting(list).map((r) => r.id)).toEqual(['a', 'b'])
  })
  it('offers only candidates still on the list', () => {
    const l = [{ id: 'L3' }] as Lead[]
    expect(candidatesOf(reply({ candidateIds: ['L3', 'gone'] }), l)).toEqual(l)
  })
  it('words the note the same as the server does', () => {
    expect(replyNote(reply({ body: 'ok' }))).toBe('Replied by text: "ok"')
    expect(replyNote(reply({ isStop: true, body: 'STOP' }))).toBe('Texted STOP, so no more texts.')
  })
})
