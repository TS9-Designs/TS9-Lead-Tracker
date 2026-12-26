import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleCal } from '../functions/cal-webhook'
import { handleIntake } from '../functions/lead-intake'
import { handleNotify } from '../functions/notify-request'
import { handlePayment } from '../functions/notify-payment'
import { handleMailchimp } from '../functions/mailchimp-summary'
import { handleMetaAds, lastTwoWeeks, sameDaysLastMonth } from '../functions/meta-ads-summary'
import { matchLead } from '../lib/server'

const env = {
  SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_test',
  CAL_WEBHOOK_SECRET: 'calsecret',
  INTAKE_SECRET: 'intakesecret',
}

type Row = Record<string, unknown>
let leads: Row[]
let updates: Row[]
let calls: { method: string; url: string; body?: Row }[]

beforeEach(() => {
  leads = [
    { id: 'L1', name: 'Edward K Mensah', stage: 'New lead', call_date: null, lead_date: '2026-11-23' },
    { id: 'L2', name: 'Kenyatta Johnigan-Dumas', stage: 'Call booked', call_date: '2026-12-08', lead_date: '2026-11-08' },
  ]
  updates = []
  calls = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = init.body ? (JSON.parse(init.body as string) as Row) : undefined
    const method = init.method ?? 'GET'
    calls.push({ method, url, body })
    const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
    if (url.includes('/rest/v1/leads?select')) return ok(leads)
    if (url.includes('/rest/v1/leads?on_conflict')) {
      if (leads.some((l) => l.external_id === body?.external_id)) return ok([])
      const row = { id: `N${leads.length}`, ...body }
      leads.push(row)
      return ok([row])
    }
    if (url.includes('/rest/v1/leads') && method === 'POST') {
      const row = { id: `N${leads.length}`, ...body }
      leads.push(row)
      return ok([row])
    }
    if (url.includes('/rest/v1/lead_updates') && method === 'GET') {
      return ok(updates.filter((u) => url.includes(encodeURIComponent(u.body as string))))
    }
    if (url.includes('/rest/v1/lead_updates') && method === 'POST') {
      updates.push(body ?? {})
      return ok([body])
    }
    return ok([])
  })
})
afterEach(() => vi.unstubAllGlobals())

const cal = (event: unknown, secret = env.CAL_WEBHOOK_SECRET) => {
  const raw = JSON.stringify(event)
  const sig = createHmac('sha256', secret).update(raw).digest('hex')
  return new Request('https://t/api/cal-webhook', { method: 'POST', body: raw, headers: { 'x-cal-signature-256': sig } })
}
const booking = (triggerEvent: string, name: string, startTime: string, extra = {}) => ({
  triggerEvent,
  payload: { startTime, attendees: [{ name, email: 'secret@example.com' }], ...extra },
})

describe('name matching', () => {
  it('finds a lead with a middle initial', () => {
    expect(matchLead(leads as never, 'Edward Mensah')?.id).toBe('L1')
  })
  it('finds a lead by first and last name inside a longer name', () => {
    expect(matchLead(leads as never, 'kenyatta dumas')?.id).toBe('L2')
  })
  it('does not match on a single shared first name', () => {
    expect(matchLead(leads as never, 'Edward')).toBeNull()
  })
})

describe('cal webhook', () => {
  it('rejects a bad signature', async () => {
    const res = await handleCal(cal(booking('BOOKING_CREATED', 'Edward Mensah', '2026-12-08T17:15:00Z'), 'wrong'), env)
    expect(res.status).toBe(401)
    expect(calls.length).toBe(0)
  })

  it('moves a matched lead to Call booked with the Eastern date and logs it', async () => {
    const res = await handleCal(cal(booking('BOOKING_CREATED', 'Edward Mensah', '2026-12-08T17:15:00Z', { additionalNotes: 'Garage ADU' })), env)
    expect(res.status).toBe(200)
    const patch = calls.find((c) => c.method === 'PATCH')
    expect(patch?.url).toContain('id=eq.L1')
    expect(patch?.body).toMatchObject({ call_date: '2026-12-08', stage: 'Call booked' })
    expect(updates[0].body).toContain('Tue 8 Dec, 12:15 pm ET')
    expect(updates[0].body).toContain('Garage ADU')
  })

  it('uses the Eastern date for a late-evening booking', async () => {
    await handleCal(cal(booking('BOOKING_CREATED', 'Edward Mensah', '2026-12-09T02:00:00Z')), env)
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ call_date: '2026-12-08' })
  })

  it('creates a lead when nobody matches and keeps the booker\'s email', async () => {
    const res = await handleCal(cal(booking('BOOKING_CREATED', 'New Person', '2026-12-10T15:00:00Z')), env)
    expect(await res.json()).toHaveProperty('created')
    const insert = calls.find((c) => c.method === 'POST' && c.url.endsWith('/leads'))
    expect(insert?.body).toMatchObject({ name: 'New Person', source: 'Other', stage: 'Call booked' })
    expect(insert?.body).toMatchObject({ email: 'secret@example.com' })
  })

  it('does not log the same booking twice', async () => {
    const e = booking('BOOKING_CREATED', 'Edward Mensah', '2026-12-08T17:15:00Z')
    await handleCal(cal(e), env)
    await handleCal(cal(e), env)
    expect(updates.length).toBe(1)
  })

  it('clears the call when that booking is cancelled', async () => {
    const res = await handleCal(cal(booking('BOOKING_CANCELLED', 'Kenyatta Dumas', '2026-12-08T17:15:00Z')), env)
    expect(res.status).toBe(200)
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ call_date: null, stage: 'Contacted' })
    expect(updates[0].body).toContain('cancelled')
  })

  it('answers a test ping', async () => {
    expect((await handleCal(cal({ triggerEvent: 'PING' }), env)).status).toBe(200)
  })
})

describe('lead intake', () => {
  const post = (body: unknown, secret = env.INTAKE_SECRET) =>
    new Request('https://t/api/lead-intake', { method: 'POST', body: JSON.stringify(body), headers: { 'x-intake-secret': secret } })
  const lead = { externalId: 'meta-1', name: 'Pat Smith', size: '1,000-5,000 sqft', type: 'Residential', location: 'Ohio', start: 'As soon as possible' }

  it('rejects a wrong secret', async () => {
    expect((await handleIntake(post(lead, 'nope'), env)).status).toBe(401)
  })

  it('adds a lead, works out big from the range, and keeps the contact details', async () => {
    const res = await handleIntake(post({ ...lead, email: 'a@b.com', phone: '+15550001111' }), env)
    expect(res.status).toBe(200)
    const insert = calls.find((c) => c.url.includes('on_conflict'))
    expect(insert?.body).toMatchObject({ name: 'Pat Smith', band: 'big', rate: 5, stage: 'New lead', external_id: 'meta-1', note: 'Start: As soon as possible.' })
    expect(insert?.body).toMatchObject({ email: 'a@b.com', phone: '+15550001111' })
    expect(updates[0].body).toContain('Meta lead form')
  })

  it('turns a Meta timestamp into the Eastern date and start slugs into words', async () => {
    await handleIntake(post({ ...lead, leadDate: '2026-12-07T02:30:00.000Z', start: 'in_the_next_12_months' }), env)
    const insert = calls.find((c) => c.url.includes('on_conflict'))
    expect(insert?.body).toMatchObject({ lead_date: '2026-12-06', note: 'Start: in the next 12 months.' })
  })

  it('accepts a start sent as a list', async () => {
    await handleIntake(post({ ...lead, start: ['as_soon_as_possible'] }), env)
    expect(calls.find((c) => c.url.includes('on_conflict'))?.body).toMatchObject({ note: 'Start: as soon as possible.' })
  })

  it('skips a lead it already has', async () => {
    await handleIntake(post(lead), env)
    const res = await handleIntake(post(lead), env)
    expect(await res.json()).toEqual({ duplicate: true })
    expect(updates.length).toBe(1)
  })

  it('requires a name and id', async () => {
    expect((await handleIntake(post({ name: 'x' }), env)).status).toBe(400)
  })
})

describe('request emails', () => {
  const notifyEnv = { ...env, RESEND_API_KEY: 're_test', NOTIFY_FROM: 'TS9 Tracker <tracker@example.com>' }
  const reqRow = { id: '11111111-1111-1111-1111-111111111111', lead_id: 'L1', from_email: 'martinwangata@gmail.com', to_email: 'ts9designs@gmail.com', body: 'How much did Razvan pay?', done_at: null, notified_at: null }
  let sent: Row[]
  let patched: Row[]
  const run = (token: string | null, user: string, row: Row | null = reqRow, team = true) => {
    sent = []
    patched = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const u = String(url)
      if (u.includes('/auth/v1/user')) return new Response(JSON.stringify({ email: user }), { status: 200 })
      if (u.includes('api.resend.com')) { sent.push(JSON.parse(init.body as string)); return new Response('{}', { status: 200 }) }
      if (init.method === 'PATCH') { patched.push(JSON.parse(init.body as string)); return new Response('', { status: 200 }) }
      if (u.includes('lead_requests')) return new Response(JSON.stringify(row ? [row] : []), { status: 200 })
      if (u.includes('team_members')) return new Response(JSON.stringify(team ? [{ email: 'x' }] : []), { status: 200 })
      return new Response(JSON.stringify([{ name: 'Razvan Grigoras' }]), { status: 200 })
    })
    return handleNotify(
      new Request('https://x/api/notify-request', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ requestId: reqRow.id }) }),
      notifyEnv,
    )
  }
  it('emails the recipient once, from the sender', async () => {
    const res = await run('jwt', 'martinwangata@gmail.com')
    expect(await res.json()).toEqual({ sent: true })
    expect(sent[0]).toMatchObject({ to: ['ts9designs@gmail.com'], subject: 'Martin asked about Razvan Grigoras' })
    expect(patched[0]).toHaveProperty('notified_at')
  })
  it('refuses a signed-in person who is not the sender', async () => {
    expect((await run('jwt', 'ts9designs@gmail.com')).status).toBe(403)
    expect(sent).toHaveLength(0)
  })
  it('does nothing without a sign-in, or when already emailed', async () => {
    expect((await run(null, 'martinwangata@gmail.com')).status).toBe(401)
    await run('jwt', 'martinwangata@gmail.com', { ...reqRow, notified_at: '2026-12-08T00:00:00Z' })
    expect(sent).toHaveLength(0)
  })
  it('skips quietly when email is not set up', async () => {
    const res = await handleNotify(new Request('https://x', { method: 'POST' }), env)
    expect(await res.json()).toEqual({ skipped: 'not configured' })
  })
})

describe('mailchimp summary', () => {
  const token = (aal: string) => `x.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.y`
  const ask = (t?: string) => new Request('https://t/api/mailchimp-summary', { headers: t ? { authorization: `Bearer ${t}` } : {} })
  const stub = (onTeam = true, sms = true) =>
    vi.stubGlobal('fetch', async (url: string) => {
      const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
      if (url.includes('/auth/v1/user')) return ok({ email: 'a@example.com' })
      if (url.includes('/rest/v1/team_members')) return ok(onTeam ? [{ email: 'a@example.com' }] : [])
      // Like Mailchimp, the total is 0 unless asked for.
      if (url.includes('/3.0/lists')) return ok({ lists: [{ stats: { member_count: 8, total_contacts: url.includes('include_total_contacts=true') ? 10 : 0 } }] })
      if (url.includes('status=schedule'))
        return ok({ campaigns: [{ settings: { subject_line: 'Holiday hours' }, send_time: '2027-12-20T15:00:00Z', recipients: { recipient_count: 400 } }] })
      if (url.includes('/3.0/sms-campaigns'))
        return sms ? ok({ sms_campaigns: [{ status: 'sent', send_time: new Date(Date.now() - 86_400_000).toISOString(), recipient_count: 40 }] }) : new Response('', { status: 404 })
      return ok({ campaigns: [{ settings: { subject_line: 'Hello' }, send_time: '2026-12-07T18:00:00Z', emails_sent: 8, report_summary: { open_rate: 0.5, click_rate: 0.25 } }] })
    })

  it('refuses anyone not signed in with two steps and on the team', async () => {
    stub()
    expect((await handleMailchimp(ask(), env)).status).toBe(401)
    expect((await handleMailchimp(ask(token('aal1')), env)).status).toBe(401)
    stub(false)
    expect((await handleMailchimp(ask(token('aal2')), env)).status).toBe(401)
  })

  it('says so when no key is set', async () => {
    stub()
    expect(await (await handleMailchimp(ask(token('aal2')), env)).json()).toEqual({ configured: false })
  })

  it('returns totals and recent campaign results', async () => {
    stub()
    const res = await handleMailchimp(ask(token('aal2')), { ...env, MAILCHIMP_API_KEY: 'abc-us22' })
    expect(await res.json()).toEqual({
      configured: true,
      contacts: 10,
      emailSubscribers: 8,
      campaigns: [{ subject: 'Hello', sentAt: '2026-12-07T18:00:00Z', recipients: 8, openRate: 0.5, clickRate: 0.25 }],
      texts: [{ sentAt: expect.any(String), texts: 40 }],
      scheduledEmails: [{ name: 'Holiday hours', sendAt: '2027-12-20T15:00:00Z', recipients: 400 }],
      scheduledTexts: [],
    })
  })

  it('names blog emails after their posts, finding the feed on the RSS campaign that sent them', async () => {
    stub()
    const original = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
      if (url.includes('type=rss')) return ok({ campaigns: [{ id: 'parent', rss_opts: { feed_url: 'https://ts9.example/feed', frequency: 'weekly' } }] })
      if (url === 'https://ts9.example/feed')
        return new Response('<rss><channel><item><title>Deck ideas</title><pubDate>2026-12-06T10:00:00Z</pubDate></item></channel></rss>')
      if (url.includes('status=sent'))
        return ok({ campaigns: [{ type: 'rss', parent_campaign_id: 'parent', settings: { subject_line: 'New blogs' }, send_time: '2026-12-07T18:00:00Z', emails_sent: 8 }] })
      return original(url, init)
    })
    const body = await (await handleMailchimp(ask(token('aal2')), { ...env, MAILCHIMP_API_KEY: 'abc-us22' })).json()
    expect((body as { campaigns: { subject: string }[] }).campaigns[0].subject).toBe('Blog: Deck ideas')
  })

  it('still shows the emails when the account has no texts', async () => {
    stub(true, false)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const body = await (await handleMailchimp(ask(token('aal2')), { ...env, MAILCHIMP_API_KEY: 'abc-us22' })).json()
    expect(body).toMatchObject({ configured: true, emailSubscribers: 8, texts: null, scheduledTexts: [] })
  })
})

describe('meta ads summary', () => {
  const token = (aal: string) => `x.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.y`
  const ask = (t?: string) => new Request('https://t/api/meta-ads-summary', { headers: t ? { authorization: `Bearer ${t}` } : {} })
  beforeEach(() =>
    vi.stubGlobal('fetch', async (url: string) => {
      const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
      if (url.includes('/auth/v1/user')) return ok({ email: 'a@example.com' })
      if (url.includes('/rest/v1/team_members')) return ok([{ email: 'a@example.com' }])
      if (url.includes('date_preset=this_month')) return ok({ data: [] })
      if (url.includes('time_range=') && decodeURIComponent(url).includes('"until":"2026-12-11"'))
        return ok({ data: [{ spend: '70', reach: '400', actions: [{ action_type: 'lead', value: '4' }] }] })
      if (url.includes('time_range=')) return ok({ data: [{ spend: '20', reach: '100' }] })
      return ok({ data: [{ spend: '100.50', reach: '900', actions: [{ action_type: 'link_click', value: '40' }, { action_type: 'lead', value: '5' }] }] })
    }),
  )

  it('refuses anyone not signed in with two steps', async () => {
    expect((await handleMetaAds(ask(), env)).status).toBe(401)
    expect((await handleMetaAds(ask(token('aal1')), env)).status).toBe(401)
  })

  it('says so when no token is set', async () => {
    expect(await (await handleMetaAds(ask(token('aal2')), env)).json()).toEqual({ configured: false })
  })

  it('compares with the same days of last month, even when that month is shorter', () => {
    expect(sameDaysLastMonth('2026-12-10')).toEqual({ since: '2026-11-01', until: '2026-11-10' })
    expect(sameDaysLastMonth('2027-03-31')).toEqual({ since: '2027-02-01', until: '2027-02-28' })
    expect(sameDaysLastMonth('2027-01-05')).toEqual({ since: '2026-12-01', until: '2026-12-05' })
  })

  it('compares the last 7 full days with the 7 before, across a month end', () => {
    expect(lastTwoWeeks('2026-12-12')).toEqual({
      week: { since: '2026-12-05', until: '2026-12-11' },
      before: { since: '2026-11-28', until: '2026-12-04' },
    })
    expect(lastTwoWeeks('2027-01-03').week).toEqual({ since: '2026-12-27', until: '2027-01-02' })
  })

  it('returns this month, the last two weeks and all time, with zeros when nothing ran', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-12T17:00:00Z'), toFake: ['Date'] })
    const res = await handleMetaAds(ask(token('aal2')), { ...env, META_ACCESS_TOKEN: 'test-token' })
    expect(await res.json()).toEqual({
      configured: true,
      month: { spend: 0, reach: 0, leads: 0 },
      previous: { spend: 20, reach: 100, leads: 0 },
      allTime: { spend: 100.5, reach: 900, leads: 5 },
      week: { spend: 70, reach: 400, leads: 4 },
      lastWeek: { spend: 20, reach: 100, leads: 0 },
    })
    vi.useRealTimers()
  })
})

describe('website leads', () => {
  const send = (secret: string, e: Record<string, string> = { ...env, WEBSITE_INTAKE_SECRET: 'websecret' }) =>
    handleIntake(
      new Request('https://t/api/lead-intake', {
        method: 'POST',
        headers: { 'x-intake-secret': secret },
        body: JSON.stringify({ externalId: 'web:1', name: 'Web Person', email: 'Web@Example.com', size: '4000 sq ft' }),
      }),
      e,
    )

  it('adds a lead marked as coming from the website', async () => {
    expect((await send('websecret')).status).toBe(200)
    expect(leads.at(-1)).toMatchObject({ source: 'Website', updated_by: 'Website form', email: 'web@example.com', band: 'big' })
    expect(updates.at(-1)).toMatchObject({ body: 'Lead came in through the website form.' })
  })

  it('keeps Meta leads marked as Meta', async () => {
    await send(env.INTAKE_SECRET)
    expect(leads.at(-1)).toMatchObject({ source: 'Meta lead ad', updated_by: 'Meta lead form' })
  })

  it('refuses a wrong or empty secret', async () => {
    expect((await send('nope')).status).toBe(401)
    expect((await send('', env)).status).toBe(401)
  })

  const cameFrom = {
    first: { ref: 'chatgpt.com', page: '/guides/adu-permit-drawings.html', at: Date.UTC(2026, 11, 3), utm: { source: 'chatgpt.com' } },
    last: { ref: 'www.google.com', page: '/permit-estimate.html', at: Date.UTC(2026, 11, 20), evil: '<script>' },
  }
  const sendWith = (secret: string, extra: Record<string, unknown>) =>
    handleIntake(
      new Request('https://t/api/lead-intake', {
        method: 'POST',
        headers: { 'x-intake-secret': secret },
        body: JSON.stringify({ externalId: 'web:2', name: 'Web Person', email: 'web@example.com', ...extra }),
      }),
      { ...env, WEBSITE_INTAKE_SECRET: 'websecret' },
    )

  it('keeps where a website lead came from, cleaned, and says it in the first update', async () => {
    expect((await sendWith('websecret', { cameFrom })).status).toBe(200)
    expect(leads.at(-1)?.came_from).toEqual({
      first: cameFrom.first,
      last: { ref: 'www.google.com', page: '/permit-estimate.html', at: Date.UTC(2026, 11, 20) },
    })
    expect(updates.at(-1)).toMatchObject({ body: 'Lead came in through the website form, from Google.' })
  })

  it('leaves it out for Meta leads and for a note that is not one', async () => {
    await sendWith(env.INTAKE_SECRET, { cameFrom })
    expect(leads.at(-1)).not.toHaveProperty('came_from')
    await sendWith('websecret', { externalId: 'web:3', cameFrom: 'google' })
    expect(leads.at(-1)).not.toHaveProperty('came_from')
    expect(updates.at(-1)).toMatchObject({ body: 'Lead came in through the website form.' })
  })

  it('still saves the lead if the database has no came_from column yet', async () => {
    const real = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) =>
      url.includes('on_conflict') && String(init.body).includes('came_from')
        ? new Response(JSON.stringify({ code: 'PGRST204', message: "Could not find the 'came_from' column of 'leads' in the schema cache" }), { status: 400 })
        : real(url, init),
    )
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await sendWith('websecret', { cameFrom })).status).toBe(200)
    expect(leads.at(-1)).toMatchObject({ name: 'Web Person', source: 'Website' })
    expect(leads.at(-1)).not.toHaveProperty('came_from')
    expect(quiet).toHaveBeenCalled()
    quiet.mockRestore()
  })
})

describe('payment emails', () => {
  const payEnv = { ...env, RESEND_API_KEY: 're_test', NOTIFY_FROM: 'TS9 Tracker <tracker@example.com>' }
  const id = '22222222-2222-2222-2222-222222222222'
  const token = `x.${Buffer.from(JSON.stringify({ aal: 'aal2' })).toString('base64url')}.y`
  const team = [
    { email: 'ts9designs@gmail.com', name: 'Nadif', role: 'owner' },
    { email: 'martinwangata@gmail.com', name: null, role: 'marketing' },
  ]
  let sent: Row[][]
  let writes: { method: string; url: string; body: Row }[]
  const run = (opts: { notice?: number | null; announced?: number[]; payments?: number[]; claimed?: boolean; user?: string } = {}) => {
    const { notice = 1000, announced = [1000], payments = [1000, 2500], claimed = true, user = 'ts9designs@gmail.com' } = opts
    sent = []
    writes = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const u = String(url)
      const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 })
      if (u.includes('/auth/v1/user')) return ok({ email: user })
      if (u.includes('api.resend.com')) { sent.push(JSON.parse(init.body as string)); return ok({}) }
      if (init.method === 'PATCH' || init.method === 'POST') {
        writes.push({ method: init.method, url: u, body: JSON.parse(init.body as string) })
        return ok(claimed ? [{}] : [])
      }
      if (u.includes('team_members?select=email&')) return ok([{ email: user }])
      if (u.includes('team_members')) return ok(team)
      if (u.includes('payment_notices')) return ok(notice === null ? [] : [{ total: notice, announced }])
      return ok([{ id, name: 'Razvan Grigoras', rate: 5, payments: payments.map((amount) => ({ date: '2026-12-01', amount })) }])
    })
    return handlePayment(new Request('https://x/api/notify-payment', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ leadId: id }) }), payEnv)
  }

  it('emails everyone else the new amount, with the bonus for marketing', async () => {
    expect(await (await run()).json()).toEqual({ sent: 1 })
    expect(sent[0]).toHaveLength(1)
    expect(sent[0][0]).toMatchObject({ to: ['martinwangata@gmail.com'], subject: '💸 Razvan Grigoras just paid $2,500' })
    expect(sent[0][0].text).toContain('Cha-ching, Martin!')
    expect(sent[0][0].text).toContain('Nadif logged it')
    expect(sent[0][0].text).toContain('$3,500 so far')
    expect(sent[0][0].text).toContain('Your bonus from this payment: $125 (5%)')
    expect(writes[0]).toMatchObject({ method: 'PATCH', body: { total: 3500, announced: [1000, 2500] } })
    expect(writes[0].url).toContain('total=eq.1000')
  })
  it('announces the whole amount on a lead it has not seen', async () => {
    await run({ notice: null, payments: [800] })
    expect(writes[0]).toMatchObject({ method: 'POST', body: { lead_id: id, total: 800 } })
    expect(sent[0][0].subject).toBe('💸 Razvan Grigoras just paid $800')
  })
  it('sends nothing when nothing new came in, a payment was removed, or someone else got there first', async () => {
    await run({ notice: 3500 })
    await run({ notice: 5000 })
    await run({ claimed: false })
    expect(sent).toHaveLength(0)
  })
  it('does not announce a payment again when it is taken away and put back', async () => {
    // $2,500 was announced, then removed (the total went down to $1,000), and now it is back.
    expect(await (await run({ notice: 1000, announced: [1000, 2500] })).json()).toEqual({ skipped: 'announced before' })
    expect(sent).toHaveLength(0)
    expect(writes[0]).toMatchObject({ body: { total: 3500, announced: [1000, 2500] } })
  })
  it('refuses anyone not on the team', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }))
    const res = await handlePayment(new Request('https://x', { method: 'POST', body: JSON.stringify({ leadId: id }) }), payEnv)
    expect(res.status).toBe(401)
  })
})
