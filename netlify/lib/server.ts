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

export const tokens = (name: string) =>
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

export type ReplyMatch = 'thread' | 'name' | 'ambiguous' | 'none'

/**
 * Which lead a text reply belongs to. A conversation already tied to a lead keeps that lead. Otherwise
 * the name has to pick out one lead: if several have it, the reply is left for a person to place.
 */
export function matchReply(
  leads: LeadStub[],
  name: string,
  threadLeadId: string | null,
): { match: ReplyMatch; lead: LeadStub | null; candidates: LeadStub[] } {
  const byThread = threadLeadId ? leads.find((l) => l.id === threadLeadId) : undefined
  if (byThread) return { match: 'thread', lead: byThread, candidates: [] }
  const want = tokens(name).join(' ')
  if (!want) return { match: 'none', lead: null, candidates: [] }
  const exact = leads.filter((l) => tokens(l.name).join(' ') === want)
  if (exact.length === 1) return { match: 'name', lead: exact[0], candidates: [] }
  if (exact.length > 1) return { match: 'ambiguous', lead: null, candidates: exact }
  const loose = matchLead(leads, name)
  // Several leads can contain the same words ("Abel" and "Abel Kassa"): only a single one counts as found.
  const have = tokens(name)
  const many = leads.filter((l) => {
    const t = tokens(l.name)
    const [short, long] = have.length <= t.length ? [have, t] : [t, have]
    return short.length >= 2 && short.every((w) => long.includes(w))
  })
  if (loose && many.length === 1) return { match: 'name', lead: loose, candidates: [] }
  if (many.length > 1) return { match: 'ambiguous', lead: null, candidates: many }
  return { match: 'none', lead: null, candidates: [] }
}

/** A reply that opts the person out of texts. */
export const isStop = (body: string) => /^\s*(stop|stopall|unsubscribe|cancel|end|quit)\b[\s.!]*$/i.test(body)

/** The conversation id from Mailchimp's "View Message" link, which is either the inbox address itself or a click-tracking wrapper around it. */
export function threadIdFrom(link: string): string | null {
  const find = (s: string) => /[?&]thread_id=([0-9a-f]{32})/i.exec(s)?.[1]?.toLowerCase() ?? null
  const direct = find(link)
  if (direct) return direct
  try {
    const p = new URL(link).searchParams.get('p')
    if (p) return find(Buffer.from(p, 'base64').toString('utf8'))
  } catch {
    /* not a link */
  }
  return null
}
