import { firstName } from '../../src/lib/requests'
import { pushTo } from '../lib/push'
import { clip, json, rest, type Env } from '../lib/server'

interface RequestRow {
  id: string
  lead_id: string
  from_email: string
  to_email: string
  body: string
  done_at: string | null
  notified_at: string | null
}

/**
 * Emails the person a request was sent to. The caller must be signed in as the sender, so nobody can
 * make the tracker email text they did not write. Each request is emailed once.
 */
export async function handleNotify(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!env.RESEND_API_KEY || !env.NOTIFY_FROM || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(200, { skipped: 'not configured' })

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return json(401, { error: 'Sign in first' })
  const who = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_SECRET_KEY, Authorization: `Bearer ${token}` },
  })
  if (!who.ok) return json(401, { error: 'Sign in first' })
  const sender = String(((await who.json()) as { email?: string }).email ?? '').toLowerCase()

  let id = ''
  try {
    id = String(((await req.json()) as { requestId?: unknown }).requestId ?? '')
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: 'Bad request id' })

  const [r] = await rest<RequestRow[]>(env, 'GET', `lead_requests?select=*&id=eq.${id}`)
  if (!r || r.from_email.toLowerCase() !== sender) return json(403, { error: 'Not your request' })
  if (r.notified_at || r.done_at) return json(200, { skipped: 'already handled' })

  const team = await rest<{ email: string }[]>(env, 'GET', `team_members?select=email&email=eq.${encodeURIComponent(r.to_email.toLowerCase())}`)
  if (!team.length) return json(200, { skipped: 'recipient is not on the team' })
  const [lead] = await rest<{ name: string }[]>(env, 'GET', `leads?select=name&id=eq.${r.lead_id}`)

  const name = clip(lead?.name, 120) || 'a lead'
  const from = firstName(r.from_email)
  const app = (env.APP_URL ?? 'https://tracker.ts9designs.com').replace(/\/+$/, '')
  const pushed = await pushTo(env, [{ email: r.to_email, alert: { title: `${from} asked about ${name}`, body: clip(r.body, 180), url: `/?lead=${r.lead_id}`, tag: `request-${id}` } }])
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.NOTIFY_FROM,
      to: [r.to_email],
      subject: `${from} asked about ${name}`,
      text: `${from} asked you about ${name}:\n\n${clip(r.body, 1000)}\n\nOpen the tracker to answer and mark it done:\n${app}\n`,
    }),
  })
  if (!res.ok) {
    console.error('Email failed', res.status, await res.text())
    return json(502, { error: 'Email failed' })
  }
  await rest(env, 'PATCH', `lead_requests?id=eq.${id}`, { notified_at: new Date().toISOString() }, 'return=minimal')
  return json(200, pushed ? { sent: true, pushed } : { sent: true })
}

export default async (req: Request) => {
  try {
    return await handleNotify(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

export const config = { path: '/api/notify-request' }
