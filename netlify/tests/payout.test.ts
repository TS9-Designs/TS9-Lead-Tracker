import { afterEach, describe, expect, it, vi } from 'vitest'
import { handlePayout, stillOwed } from '../functions/notify-payout'

const pushed = vi.hoisted(() => [] as { endpoint: string; alert: Record<string, string> }[])
vi.mock('web-push', () => ({
  sendNotification: async (sub: { endpoint: string }, payload: string) => {
    pushed.push({ endpoint: sub.endpoint, alert: JSON.parse(payload) })
  },
}))

type Row = Record<string, unknown>
const env = {
  SUPABASE_URL: 'https://db.example',
  SUPABASE_SECRET_KEY: 'secret',
  RESEND_API_KEY: 're_test',
  NOTIFY_FROM: 'TS9 Tracker <tracker@example.com>',
}
const alerts = { ...env, VAPID_PUBLIC_KEY: 'pub', VAPID_PRIVATE_KEY: 'priv' }
const nadifsPhone = { endpoint: 'https://push.example/nadif', email: 'nadif@example.com', p256dh: 'k', auth: 'a' }
const martinsPhone = { endpoint: 'https://push.example/martin', email: 'martin@example.com', p256dh: 'k', auth: 'a' }
const id = '33333333-3333-3333-3333-333333333333'
const token = `x.${Buffer.from(JSON.stringify({ aal: 'aal2' })).toString('base64url')}.y`
const team = [
  { email: 'nadif@example.com', name: 'Nadif', role: 'owner' },
  { email: 'martin@example.com', name: 'Martin', role: 'marketing' },
]

afterEach(() => vi.unstubAllGlobals())

describe('stillOwed', () => {
  it('is the bonus earned on every payment less what was paid out, never below zero', () => {
    const leads = [{ rate: 5, payments: [{ amount: 10000 }, { amount: '2000' }] }, { rate: 0, payments: [{ amount: 9000 }] }, { rate: 5, payments: null }]
    expect(stillOwed(leads, [{ amount: 200 }, { amount: '100' }])).toBe(300)
    expect(stillOwed(leads, [{ amount: 1000 }])).toBe(0)
  })
})

describe('payout alerts', () => {
  let sent: Row[][]
  let claims: string[]
  /** `by` is whoever recorded the payout in the database. */
  const run = (opts: { user?: string; by?: string; claimed?: boolean; note?: string; config?: Record<string, string> } = {}) => {
    const { user = 'nadif@example.com', by = user, claimed = true, note = 'November bonus', config = env } = opts
    sent = []
    claims = []
    pushed.length = 0
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      const u = String(url)
      const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 })
      if (u.includes('/auth/v1/user')) return ok({ email: user })
      if (u.includes('api.resend.com')) {
        sent.push(JSON.parse(init.body as string) as Row[])
        return ok({})
      }
      if (u.includes('team_members?select=email&')) return ok([{ email: user }])
      if (u.includes('team_members')) return ok(team)
      if (init.method === 'PATCH') {
        claims.push(u)
        // Like the database, the claim only takes a payout recorded by whoever the URL names.
        const recorder = decodeURIComponent(u.match(/paid_by=eq\.([^&]+)/)?.[1] ?? '')
        return ok(claimed && recorder === by ? [{ id, amount: '500', paid_on: '2026-12-05', note, notified_at: null }] : [])
      }
      if (u.includes('push_subscriptions')) return ok([u.includes('martin') ? martinsPhone : nadifsPhone])
      if (u.includes('leads?select=rate,payments')) return ok([{ rate: 5, payments: [{ amount: 34000 }] }])
      if (u.includes('bonus_payouts?select=amount')) return ok([{ amount: 500 }])
      return ok([])
    })
    return handlePayout(new Request('https://x/api/notify-payout', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ payoutId: id }) }), config)
  }

  it('emails the bonus earner the amount, the note and what is still to pay', async () => {
    expect(await (await run()).json()).toEqual({ sent: 1 })
    expect(claims[0]).toContain(`bonus_payouts?id=eq.${id}&paid_by=eq.nadif%40example.com&notified_at=is.null`)
    expect(sent[0]).toHaveLength(1)
    expect(sent[0][0]).toMatchObject({ to: ['martin@example.com'], subject: '💰 Nadif paid your bonus: $500' })
    expect(sent[0][0].text).toContain('Nice one, Martin!')
    expect(sent[0][0].text).toContain('Note: November bonus')
    expect(sent[0][0].text).toContain('$1,200 still to pay.')
    expect(sent[0][0].text).toContain('See your bonus: https://tracker.ts9designs.com/bonus')
    expect(sent[0][0].html).toContain('href="https://tracker.ts9designs.com/bonus"')
  })

  it('sends the bonus earner a phone alert too, which opens the Bonus page', async () => {
    expect(await (await run({ config: alerts })).json()).toEqual({ sent: 1, pushed: 1 })
    expect(pushed).toEqual([{
      endpoint: martinsPhone.endpoint,
      alert: { title: '💰 Nadif paid your bonus: $500', body: 'November bonus. $1,200 still to pay.', url: '/bonus', tag: `payout-${id}` },
    }])
  })

  it('sends nothing twice, or for a payout already removed', async () => {
    await run({ claimed: false })
    expect(sent).toHaveLength(0)
  })

  it('tells the owner with a phone alert, and no email, when the person earning the bonus records a payout', async () => {
    expect(await (await run({ user: 'martin@example.com', config: alerts })).json()).toEqual({ pushed: 1 })
    expect(claims[0]).toContain(`paid_by=eq.martin%40example.com&notified_at=is.null`)
    expect(sent).toHaveLength(0)
    expect(pushed).toEqual([{
      endpoint: nadifsPhone.endpoint,
      alert: { title: '💰 Martin recorded a bonus payout: $500', body: 'Paid Dec 5 · November bonus. $1,200 still to pay.', url: '/bonus', tag: `payout-${id}` },
    }])
  })

  it('only announces a payout the caller recorded', async () => {
    expect(await (await run({ user: 'martin@example.com', by: 'nadif@example.com', config: alerts })).json()).toMatchObject({ skipped: expect.any(String) })
    expect(pushed).toHaveLength(0)
    expect(sent).toHaveLength(0)
  })

  it('only takes payouts from the owner or the person earning the bonus', async () => {
    expect((await run({ user: 'sam@example.com', config: alerts })).status).toBe(403)
    expect(claims).toHaveLength(0)
    expect(sent).toHaveLength(0)
    expect(pushed).toHaveLength(0)
  })

  it('refuses a bad payout id', async () => {
    vi.stubGlobal('fetch', async (url: string) =>
      new Response(JSON.stringify(String(url).includes('/auth/v1/user') ? { email: 'nadif@example.com' } : [{ email: 'nadif@example.com' }])),
    )
    const res = await handlePayout(new Request('https://x', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ payoutId: '1; drop' }) }), env)
    expect(res.status).toBe(400)
  })
})
