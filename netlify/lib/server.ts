import { createHmac, timingSafeEqual } from 'node:crypto'

export interface Env {
  SUPABASE_URL?: string
  SUPABASE_SECRET_KEY?: string
  CAL_WEBHOOK_SECRET?: string
  INTAKE_SECRET?: string
  WEBSITE_INTAKE_SECRET?: string
  RESEND_API_KEY?: string
  NOTIFY_FROM?: string
  APP_URL?: string
  WEEKLY_TO?: string
  MAILCHIMP_API_KEY?: string
  META_ACCESS_TOKEN?: string
  META_AD_ACCOUNT_ID?: string
  VAPID_PUBLIC_KEY?: string
  VAPID_PRIVATE_KEY?: string
  VAPID_SUBJECT?: string
}

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export const hmacHex = (secret: string, body: string) =>
  createHmac('sha256', secret).update(body).digest('hex')

/** Call the Supabase REST API with the server-side secret key. */
export async function rest<T = unknown>(
  env: Env,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
  prefer?: string,
): Promise<T> {
  const base = (env.SUPABASE_URL ?? '').replace(/\/+$/, '')
  const key = env.SUPABASE_SECRET_KEY ?? ''
  const res = await fetch(`${base}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: prefer ?? 'return=representation',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Supabase ${method} ${path} failed (${res.status}): ${await res.text()}`)
  const text = await res.text()
  return (text ? JSON.parse(text) : []) as T
}

/** The caller's email if they are on the team and past two-step sign-in, the same rule the database applies to leads. */
export async function teamEmail(req: Request, env: Env): Promise<string | null> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const who = await fetch(`${env.SUPABASE_URL!.replace(/\/+$/, '')}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_SECRET_KEY!, Authorization: `Bearer ${token}` },
  })
  if (!who.ok) return null
  // Supabase has just accepted this token, so its claims can be read.
  const claims = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString() || '{}') as { aal?: string }
  if (claims.aal !== 'aal2') return null
  const email = String(((await who.json()) as { email?: string }).email ?? '').toLowerCase()
  if (!email) return null
  const rows = await rest<unknown[]>(env, 'GET', `team_members?select=email&email=eq.${encodeURIComponent(email)}`)
  return rows.length ? email : null
}

export const teamMember = async (req: Request, env: Env) => (await teamEmail(req, env)) !== null

const TZ = 'America/New_York'

/** YYYY-MM-DD in US Eastern time. */
export function etDate(d: Date): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  return p // en-CA gives YYYY-MM-DD
}

/** e.g. "Tue 8 Dec, 12:15 pm ET" */
export function etLabel(d: Date): string {
  const day = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })
    .format(d)
    .replace(',', '')
  const time = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(d).toLowerCase()
  return `${day}, ${time} ET`
}

const tokens = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z]+/)
    .filter(Boolean)

export interface LeadStub {
  id: string
  name: string
  stage: string
  call_date: string | null
  lead_date: string
  email?: string
  phone?: string
}

/**
 * Find the lead a booking belongs to, by name. Exact match first, then one name
 * containing every word of the other (so "Edward Mensah" finds "Edward K Mensah").
 * If several leads match, the most recent one wins.
 */
export function matchLead(leads: LeadStub[], name: string): LeadStub | null {
  const want = tokens(name)
  if (!want.length) return null
  const key = want.join(' ')
  const byDateDesc = (a: LeadStub, b: LeadStub) => b.lead_date.localeCompare(a.lead_date)
  const exact = leads.filter((l) => tokens(l.name).join(' ') === key).sort(byDateDesc)
  if (exact.length) return exact[0]
  const loose = leads
    .filter((l) => {
      const have = tokens(l.name)
      const [short, long] = want.length <= have.length ? [want, have] : [have, want]
      return short.length >= 2 && short.every((t) => long.includes(t))
    })
    .sort(byDateDesc)
  return loose[0] ?? null
}

export const clip = (s: unknown, n: number) => (typeof s === 'string' ? s.trim().slice(0, n) : '')
