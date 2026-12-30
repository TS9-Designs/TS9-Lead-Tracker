import type { Locator, Page } from '@playwright/test'

/**
 * A pretend Supabase for the browser tests: someone already signed in with their authenticator code, on the
 * approved list, with a few made-up leads. Nothing leaves the browser.
 */

export const ME = 'tester@example.com'
const SUPABASE = 'https://test.supabase.co'
const USER_ID = '00000000-0000-4000-8000-000000000001'

const pad = (n: number) => String(n).padStart(2, '0')
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const daysFromNow = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return day(d)
}
export const thisMonth = () => day(new Date()).slice(0, 7)

/** How long the pretend sign-in lasts, in seconds: long enough for tests that move the browser's clock weeks ahead. */
const VALID_FOR = 60 * 24 * 3600

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** A token the app reads but nothing checks: signed in, and past the two-step code (aal2). */
function accessToken() {
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    aud: 'authenticated',
    role: 'authenticated',
    sub: USER_ID,
    email: ME,
    exp: now + VALID_FOR,
    iat: now,
    aal: 'aal2',
    amr: [{ method: 'totp', timestamp: now }],
    session_id: '00000000-0000-4000-8000-000000000002',
  }
  // The library checks each part is valid base64url, but not the signature itself.
  return `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url(payload)}.${Buffer.from('not-a-real-signature').toString('base64url')}`
}

const user = {
  id: USER_ID,
  aud: 'authenticated',
  role: 'authenticated',
  email: ME,
  app_metadata: { provider: 'email' },
  user_metadata: {},
  factors: [{ id: 'factor-1', factor_type: 'totp', status: 'verified', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }],
  created_at: '2026-01-01T00:00:00Z',
}

function lead(id: string, name: string, leadDate: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name,
    lead_date: leadDate,
    captured_at: `${leadDate}T10:00:00Z`,
    source: 'Website',
    size_text: '1,200 sq ft',
    band: 'small',
    type: 'Kitchen remodel',
    location: 'Springfield',
    stage: 'New lead',
    call_date: null,
    rate: 0,
    payments: [],
    note: '',
    email: '',
    phone: '555 0100',
    owner: null,
    position: null,
    updated_by: null,
    updated_at: null,
    ...extra,
  }
}

export const LEADS = [
  lead('lead-1', 'Avery Stone', daysFromNow(0)),
  lead('lead-2', 'Blake Rivers', daysFromNow(-1), { stage: 'Call booked', call_date: daysFromNow(2) }),
  lead('lead-3', 'Casey Moore', daysFromNow(-2), { type: 'Bathroom' }),
]

type Row = Record<string, unknown> & { id: string }
type Change = 'INSERT' | 'UPDATE' | 'DELETE'

/** The tables the app saves to, as the pretend database holds them. Tests read these to see what was saved. */
export interface Db {
  leads: Row[]
  lead_updates: Row[]
  lead_requests: Row[]
  lead_history: Row[]
  bonus_payouts: Row[]
  notification_reads: Row[]
  push_subscriptions: Row[]
  sms_plan: Row[]
  site_snapshots: Row[]
}

interface Options {
  /** Hold back the leads until the test says so, to see the loading state. */
  holdLeads?: Promise<void>
  /** Others on the approved list, with the names they chose and their roles. */
  teammates?: { email: string; name: string | null; role?: 'owner' | 'marketing' | null }[]
  /** The role of the person signed in, on the approved list. */
  myRole?: 'owner' | 'marketing' | null
}

/**
 * Sign in and answer every request the app makes to Supabase and its own /api endpoints.
 *
 * Saves are kept, so a reload shows them, and every change is announced over the live connection the way
 * Supabase does. The app relies on that: a new or deleted lead only shows on screen once the announcement arrives.
 */
export async function fakeSupabase(page: Page, { holdLeads, teammates = [], myRole = null }: Options = {}) {
  const db: Db = { leads: structuredClone(LEADS), lead_updates: [], lead_requests: [], lead_history: [], bonus_payouts: [], notification_reads: [], push_subscriptions: [], sms_plan: [], site_snapshots: [] }
  const live = realtime()
  const team: { email: string; name: string | null; role?: 'owner' | 'marketing' | null }[] = [{ email: ME, name: null, role: myRole }, ...teammates]

  const session = {
    access_token: accessToken(),
    token_type: 'bearer',
    expires_in: VALID_FOR,
    expires_at: Math.floor(Date.now() / 1000) + VALID_FOR,
    refresh_token: 'fake-refresh-token',
    user,
  }
  await page.addInitScript((value) => localStorage.setItem('sb-test-auth-token', value), JSON.stringify(session))

  let next = 1
  let refusing: boolean | string = false
  // What the database's history trigger does (supabase/migrations/014_lead_history.sql).
  const SKIP = ['id', 'position', 'updated_at', 'updated_by', 'captured_at', 'external_id']
  const record = (lead_id: string, action: string, changes: Record<string, unknown> = {}) => {
    const row = { id: `lead_history-${next++}`, lead_id, action, changes, changed_by: ME, changed_at: new Date().toISOString() }
    db.lead_history.push(row)
    live.announce('lead_history', 'INSERT', row)
  }
  const diff = (before: Row, after: Row) =>
    Object.fromEntries(
      Object.keys(after)
        .filter((k) => !SKIP.includes(k) && JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null))
        .map((k) => [k, { from: before[k] ?? null, to: after[k] ?? null }]),
    )
  await page.route(`${SUPABASE}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const table = url.pathname.replace('/rest/v1/', '')

    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname.startsWith('/storage/v1/')) return json([])
    if (table === 'team_members') {
      // The app picks rows by email (email=eq.<email>), and may only change a name.
      const email = url.searchParams.get('email')?.replace(/^eq\./, '')
      const rows = team.filter((r) => !email || r.email === email)
      if (method === 'PATCH') rows.forEach((r) => Object.assign(r, { name: (request.postDataJSON() as { name: string | null }).name }))
      return json(rows)
    }
    if (!(table in db)) return method === 'GET' ? json([]) : route.fulfill({ status: 201 })

    const rows = db[table as keyof Db]
    // The app only ever picks rows by id (id=eq.<id>).
    const id = url.searchParams.get('id')?.replace(/^eq\./, '')
    const picked = id ? rows.filter((r) => r.id === id) : rows
    // .select() after a save asks for the saved rows back; .single() asks for one row, not a list.
    const answer = (saved: Row[], status: number) => {
      if (!request.headers()['prefer']?.includes('return=representation')) return route.fulfill({ status })
      return json(request.headers()['accept']?.includes('vnd.pgrst.object') ? saved[0] : saved, status)
    }

    if (method === 'GET') {
      if (table === 'leads' && holdLeads) await holdLeads
      return json(picked)
    }
    if (refusing === true || refusing === table) return json({ code: '42501', message: 'permission denied', details: null, hint: null }, 403)
    // Like the database, the owner and the person earning the bonus record payouts. The owner removes any, others
    // only those they recorded.
    if (table === 'bonus_payouts' && myRole !== 'owner') {
      if (method === 'POST' && myRole !== 'marketing')
        return json({ code: '42501', message: 'new row violates row-level security policy for table "bonus_payouts"', details: null, hint: null }, 403)
      if (method === 'DELETE') picked.splice(0, picked.length, ...picked.filter((r) => r.paid_by === ME))
    }
    if (table === 'notification_reads' && method === 'POST') {
      // Saved with upsert: one row per person, by email.
      const row = { id: ME, ...(request.postDataJSON() as Record<string, unknown>) }
      db.notification_reads = [row]
      return answer([row], 201)
    }
    if (table === 'sms_plan' && method === 'POST') {
      // Saved with upsert: the team has one row.
      db.sms_plan = [request.postDataJSON() as Row]
      return answer(db.sms_plan, 201)
    }
    if (method === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown> | Record<string, unknown>[]
      const added = (Array.isArray(body) ? body : [body]).map((r) => ({
        id: `${table}-new-${next++}`,
        created_at: new Date().toISOString(),
        updated_at: null,
        ...(table === 'bonus_payouts' ? { paid_by: ME } : {}),
        ...r,
      }))
      rows.push(...added)
      added.forEach((r) => live.announce(table, 'INSERT', r))
      if (table === 'leads')
        added.forEach((r) => record(r.id, db.lead_history.some((h) => h.lead_id === r.id && h.action === 'deleted') ? 'restored' : 'created'))
      return answer(added, 201)
    }
    if (method === 'PATCH') {
      const patch = request.postDataJSON() as Record<string, unknown>
      // Like the database, an update can only be changed by the person who wrote it.
      if (table === 'lead_updates') picked.splice(0, picked.length, ...picked.filter((r) => r.author === ME))
      picked.forEach((r) => {
        const changes = diff(r, { ...r, ...patch })
        Object.assign(r, patch)
        if (table === 'leads' && Object.keys(changes).length) record(r.id, 'changed', changes)
      })
      picked.forEach((r) => live.announce(table, 'UPDATE', r))
      return answer(picked, 200)
    }
    if (method === 'DELETE') {
      if (table === 'leads')
        picked.forEach((r) => {
          record(r.id, 'deleted', {
            lead: structuredClone(r),
            updates: db.lead_updates.filter((u) => u.lead_id === r.id),
            requests: db.lead_requests.filter((q) => q.lead_id === r.id),
          })
          db.lead_updates = db.lead_updates.filter((u) => u.lead_id !== r.id)
          db.lead_requests = db.lead_requests.filter((q) => q.lead_id !== r.id)
        })
      db[table as keyof Db] = rows.filter((r) => !picked.includes(r))
      picked.forEach((r) => live.announce(table, 'DELETE', { id: r.id }))
      return answer(picked, 200)
    }
    return route.fulfill({ status: 405 })
  })
  await page.routeWebSocket(/test\.supabase\.co/, live.connect)
  // The Meta and Mailchimp summaries are Netlify functions, which the dev server does not run.
  await page.route('**/api/*-summary', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"configured":false}' }))

  return {
    db,
    team,
    /** Turn down every save from now on, as Supabase does when it is down or a rule says no. Or only those to one table. */
    refuseSaves(table?: keyof Db) {
      refusing = table ?? true
    },
    /** Stop the live updates, as on a dropped connection. Saves still work. */
    pauseLive() {
      live.paused = true
    },
    /** Cut the live connection, as when a laptop sleeps. The app reconnects by itself. */
    dropLive() {
      live.drop()
    },
    /** Make a change as if a teammate saved it from their own computer. */
    teammate(table: keyof Db, type: Change, row: Row) {
      if (type === 'UPDATE') Object.assign(db[table].find((r) => r.id === row.id) ?? {}, row)
      live.announce(table, type, type === 'DELETE' ? { id: row.id } : (db[table].find((r) => r.id === row.id) ?? row))
    },
  }
}

/**
 * Supabase's live connection (Phoenix channels, protocol 2.0.0: each message is [join_ref, ref, topic, event, payload]).
 * It accepts the app's subscriptions and sends a change to every subscription for that table.
 */
function realtime() {
  type Socket = Parameters<Parameters<Page['routeWebSocket']>[1]>[0]
  const subscriptions: { socket: Socket; topic: string; id: number; table?: string; event: string }[] = []
  let nextId = 1

  return {
    paused: false,
    drop() {
      const sockets = new Set(subscriptions.map((s) => s.socket))
      subscriptions.length = 0
      sockets.forEach((s) => s.close())
    },
    connect(socket: Socket) {
      // A reload opens a new connection; forget the old one's subscriptions.
      socket.onClose(() => {
        for (let i = subscriptions.length - 1; i >= 0; i--) if (subscriptions[i].socket === socket) subscriptions.splice(i, 1)
      })
      socket.onMessage((message) => {
        const [joinRef, ref, topic, event, payload] = JSON.parse(String(message))
        const reply = (response: unknown) => socket.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status: 'ok', response }]))
        if (event !== 'phx_join') return reply({})
        // Hand each filter back with an id; changes name the ids they are for.
        const filters = (payload?.config?.postgres_changes ?? []) as { event: string; schema: string; table?: string }[]
        const joined = filters.map((f) => {
          const id = nextId++
          subscriptions.push({ socket, topic, id, table: f.table, event: f.event })
          return { ...f, id }
        })
        reply({ postgres_changes: joined })
      })
    },
    announce(table: string, type: Change, row: Record<string, unknown>) {
      if (this.paused) return
      const record = type === 'DELETE' ? {} : row
      const old_record = type === 'INSERT' ? {} : { id: row.id }
      // One message per channel on each connection, naming every subscription of that channel it is for.
      const sends = new Map<Socket, Map<string, number[]>>()
      for (const s of subscriptions) {
        if (s.table && s.table !== table) continue
        if (s.event !== '*' && s.event !== type) continue
        const channels = sends.get(s.socket) ?? new Map<string, number[]>()
        channels.set(s.topic, [...(channels.get(s.topic) ?? []), s.id])
        sends.set(s.socket, channels)
      }
      for (const [socket, channels] of sends) for (const [topic, ids] of channels) {
        const data = { schema: 'public', table, commit_timestamp: new Date().toISOString(), type, record, old_record, columns: [], errors: null }
        socket.send(JSON.stringify([null, null, topic, 'postgres_changes', { ids, data }]))
      }
    },
  }
}

/** On a phone the lead window folds its details to a row each. Open the one named, if it is folded. */
export async function unfold(dialog: Locator, title: string) {
  // Folded below a computer's width (lg).
  if ((dialog.page().viewportSize()?.width ?? 1280) >= 1024) return
  const row = dialog.getByRole('button', { name: new RegExp(`^${title}(\\s|$)`) })
  if ((await row.getAttribute('aria-expanded')) === 'false') await row.click()
}

/** Edit or Remove an update, from its ⋯ menu. */
export async function onUpdate(entry: Locator, action: 'Edit' | 'Remove') {
  await entry.getByRole('button', { name: 'More for this update' }).click()
  await entry.getByRole('menuitem', { name: action }).click()
}
