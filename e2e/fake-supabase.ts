import type { Page } from '@playwright/test'

/**
 * A pretend Supabase for the browser tests: someone already signed in with their authenticator code, on the
 * approved list, with a few made-up leads. Nothing leaves the browser.
 */

export const ME = 'tester@example.com'
const SUPABASE = 'https://test.supabase.co'
const USER_ID = '00000000-0000-4000-8000-000000000001'

const pad = (n: number) => String(n).padStart(2, '0')
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysFromNow = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return day(d)
}
export const thisMonth = () => day(new Date()).slice(0, 7)

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

/** A token the app reads but nothing checks: signed in, and past the two-step code (aal2). */
function accessToken() {
  const now = Math.floor(Date.now() / 1000)
  const payload = {
    aud: 'authenticated',
    role: 'authenticated',
    sub: USER_ID,
    email: ME,
    exp: now + 3600,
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

interface Options {
  /** Hold back the leads until the test says so, to see the loading state. */
  holdLeads?: Promise<void>
}

/** Sign in and answer every request the app makes to Supabase and its own /api endpoints. */
export async function fakeSupabase(page: Page, { holdLeads }: Options = {}) {
  const session = {
    access_token: accessToken(),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'fake-refresh-token',
    user,
  }
  await page.addInitScript((value) => localStorage.setItem('sb-test-auth-token', value), JSON.stringify(session))

  await page.route(`${SUPABASE}/**`, async (route) => {
    const url = new URL(route.request().url())
    const method = route.request().method()
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const table = url.pathname.replace('/rest/v1/', '')

    if (url.pathname === '/auth/v1/user') return json(user)
    if (url.pathname.startsWith('/storage/v1/')) return json([])
    if (method !== 'GET' && method !== 'HEAD') return json([], 201)
    if (table === 'team_members') return json([{ email: ME }])
    if (table === 'leads') {
      if (holdLeads) await holdLeads
      return json(LEADS)
    }
    return json([])
  })
  // Realtime: accept the connection and say nothing, so it does not keep retrying.
  await page.routeWebSocket(/test\.supabase\.co/, () => {})
  // The Meta and Mailchimp summaries are Netlify functions, which the dev server does not run.
  await page.route('**/api/*-summary', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"configured":false}' }))
}
