import { afterEach, describe, expect, it, vi } from 'vitest'
import { handlePayment } from '../functions/notify-payment'
import { handleDone } from '../functions/notify-done'
import { handleNotify } from '../functions/notify-request'
import { handlePush } from '../functions/push'
import { pushTo } from '../lib/push'

const pushed = vi.hoisted(() => [] as { endpoint: string; alert: Record<string, string> }[])
vi.mock('web-push', () => ({
  sendNotification: async (sub: { endpoint: string }, payload: string) => {
    pushed.push({ endpoint: sub.endpoint, alert: JSON.parse(payload) })
  },
}))

const env = { SUPABASE_URL: 'https://db.example', SUPABASE_SECRET_KEY: 'secret', VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv' }
const alert = { title: 'Nadif asked about Avery', body: 'Can you call?', url: '/?lead=L1', tag: 'request-1' }
const subs = [
  { endpoint: 'https://push.example/phone', email: 'martin@x.com', p256dh: 'k1', auth: 'a1' },
  { endpoint: 'https://push.example/old-laptop', email: 'martin@x.com', p256dh: 'k2', auth: 'a2' },
]

let calls: { url: string; method: string }[]
const database = (rows: unknown[]) => {
  calls = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET' })
    return new Response(init.method === 'DELETE' ? '' : JSON.stringify(rows), { status: 200 })
  })
}
afterEach(() => vi.unstubAllGlobals())

describe('phone alerts', () => {
  it('goes to every device the person turned alerts on for, and forgets one that is gone', async () => {
    database(subs)
    const sent: { endpoint: string; payload: string }[] = []
    const send = async (sub: { endpoint: string }, payload: string) => {
      if (sub.endpoint.endsWith('old-laptop')) throw Object.assign(new Error('Gone'), { statusCode: 410 })
      sent.push({ endpoint: sub.endpoint, payload })
    }
    expect(await pushTo(env, [{ email: 'Martin@x.com', alert }], send)).toBe(1)
    expect(sent).toEqual([{ endpoint: 'https://push.example/phone', payload: JSON.stringify(alert) }])
    expect(decodeURIComponent(calls[0].url)).toContain('email=in.("martin@x.com")')
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => decodeURIComponent(c.url))).toEqual([
      'https://db.example/rest/v1/push_subscriptions?endpoint=eq.https://push.example/old-laptop',
    ])
  })

  it('keeps a device after a passing failure, and never throws', async () => {
    database(subs.slice(0, 1))
    const send = async () => { throw Object.assign(new Error('Busy'), { statusCode: 503 }) }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await pushTo(env, [{ email: 'martin@x.com', alert }], send)).toBe(0)
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    vi.stubGlobal('fetch', async () => { throw new Error('offline') })
    expect(await pushTo(env, [{ email: 'martin@x.com', alert }], send)).toBe(0)
  })

  it('does nothing until the site has keys for alerts', async () => {
    database(subs)
    const send = vi.fn()
    expect(await pushTo({ ...env, VAPID_PRIVATE_KEY: '' }, [{ email: 'martin@x.com', alert }], send)).toBe(0)
    expect(send).not.toHaveBeenCalled()
    expect(await (await handlePush(new Request('https://x/api/push'), { ...env, VAPID_PUBLIC_KEY: '' })).json()).toEqual({ configured: false })
  })

  it('hands out the public key, and only sends a test to someone signed in', async () => {
    expect(await (await handlePush(new Request('https://x/api/push'), env)).json()).toEqual({ configured: true, publicKey: 'pub' })
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }))
    expect((await handlePush(new Request('https://x/api/push', { method: 'POST' }), env)).status).toBe(401)
  })
})

describe('alerts from the tracker', () => {
  const full = { ...env, RESEND_API_KEY: 're_test', NOTIFY_FROM: 'TS9 <t@example.com>' }
  const token = `x.${Buffer.from(JSON.stringify({ aal: 'aal2' })).toString('base64url')}.y`
  const lead = '22222222-2222-2222-2222-222222222222'
  const phone = (email: string) => ({ endpoint: `https://push.example/${email}`, email, p256dh: 'k', auth: 'a' })
  const answer = (user: string, rows: Record<string, unknown>) => {
    pushed.length = 0
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const u = decodeURIComponent(String(url))
      const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 })
      if (u.includes('/auth/v1/user')) return ok({ email: user })
      if (u.includes('api.resend.com') || init.method === 'PATCH' || init.method === 'POST') return ok([{}])
      const table = Object.keys(rows).find((t) => u.includes(`/rest/v1/${t}?`))
      return ok(table ? rows[table] : [])
    })
  }

  it('tells the other person about a payment, with the bonus for marketing', async () => {
    answer('ts9designs@gmail.com', {
      leads: [{ id: lead, name: 'Razvan Grigoras', rate: 5, payments: [{ amount: 1000 }, { amount: 2500 }] }],
      payment_notices: [{ total: 1000 }],
      team_members: [{ email: 'ts9designs@gmail.com', name: 'Nadif', role: 'owner' }, { email: 'martinwangata@gmail.com', name: null, role: 'marketing' }],
      push_subscriptions: [phone('martinwangata@gmail.com')],
    })
    const res = await handlePayment(new Request('https://x', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ leadId: lead }) }), full)
    expect(await res.json()).toEqual({ sent: 1, pushed: 1 })
    expect(pushed).toEqual([{
      endpoint: 'https://push.example/martinwangata@gmail.com',
      alert: { title: '💸 Razvan Grigoras just paid $2,500', body: 'Logged by Nadif. $3,500 paid so far. Your bonus: $125.', url: `/?lead=${lead}`, tag: `payment-${lead}-3500` },
    }])
  })

  it('tells the person a request or @ mention was sent to', async () => {
    const id = '11111111-1111-1111-1111-111111111111'
    answer('martinwangata@gmail.com', {
      lead_requests: [{ id, lead_id: lead, from_email: 'martinwangata@gmail.com', to_email: 'ts9designs@gmail.com', body: '@Nadif can you check the photos?', done_at: null, notified_at: null }],
      team_members: [{ email: 'ts9designs@gmail.com' }],
      leads: [{ name: 'Razvan Grigoras' }],
      push_subscriptions: [phone('ts9designs@gmail.com')],
    })
    const res = await handleNotify(new Request('https://x', { method: 'POST', headers: { authorization: 'Bearer jwt' }, body: JSON.stringify({ requestId: id }) }), full)
    expect(await res.json()).toEqual({ sent: true, pushed: 1 })
    expect(pushed[0].alert).toEqual({ title: 'Martin asked about Razvan Grigoras', body: '@Nadif can you check the photos?', url: `/?lead=${lead}`, tag: `request-${id}` })
  })
})

describe('the done alert', () => {
  const id = '33333333-3333-3333-3333-333333333333'
  const token = `x.${Buffer.from(JSON.stringify({ aal: 'aal2' })).toString('base64url')}.y`
  const asked = { id, lead_id: 'L1', from_email: 'martin@x.com', body: 'Can you send Avery the price?', done_at: '2026-12-23T15:00:00Z', done_by: 'nadif@x.com', done_notified_at: null }
  let claims: string[]
  const run = (opts: { user?: string; row?: Record<string, unknown>; claimed?: boolean } = {}) => {
    const { user = 'nadif@x.com', row = asked, claimed = true } = opts
    pushed.length = 0
    claims = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const u = String(url)
      const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 })
      if (u.includes('/auth/v1/user')) return ok({ email: user })
      if (u.includes('team_members?select=email&')) return ok([{ email: user }])
      if (u.includes('team_members?select=name')) return ok([{ name: 'Nadif' }])
      if (init.method === 'PATCH') { claims.push(u); return ok(claimed ? [{}] : []) }
      if (u.includes('lead_requests')) return ok([row])
      if (u.includes('leads?select=name')) return ok([{ name: 'Avery Stone' }])
      if (u.includes('push_subscriptions')) return ok([subs[0]])
      return ok([])
    })
    return handleDone(new Request('https://x/api/notify-done', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ requestId: id }) }), env)
  }

  it('tells whoever asked, once, when someone else marks it done', async () => {
    expect(await (await run()).json()).toEqual({ pushed: 1 })
    expect(claims[0]).toContain(`lead_requests?id=eq.${id}&done_notified_at=is.null`)
    expect(pushed).toEqual([{ endpoint: subs[0].endpoint, alert: { title: '✅ Nadif did your request on Avery Stone', body: 'Can you send Avery the price?', url: '/?lead=L1', tag: `done-${id}` } }])
  })

  it('stays quiet for your own request, one already announced, or a race lost', async () => {
    await run({ user: 'martin@x.com', row: { ...asked, done_by: 'martin@x.com' } })
    await run({ row: { ...asked, done_notified_at: '2026-12-23T15:01:00Z' } })
    await run({ claimed: false })
    expect(pushed).toHaveLength(0)
  })

  it('only takes it from whoever marked it done, and only once it is done', async () => {
    expect((await run({ user: 'other@x.com' })).status).toBe(403)
    expect((await run({ row: { ...asked, done_at: null, done_by: null } })).status).toBe(403)
    expect(claims).toHaveLength(0)
  })
})
