import { firstName } from '../../src/lib/requests'
import { pushReady, pushTo } from '../lib/push'
import { clip, json, rest, teamEmail, type Env } from '../lib/server'

interface RequestRow {
  id: string
  lead_id: string
  from_email: string
  body: string
  done_at: string | null
  done_by: string | null
  done_notified_at: string | null
}

/**
 * A phone alert for whoever asked, when someone else marks their request done. Only the person who marked it
 * done can call this, and done_notified_at is claimed first, so each request is announced once.
 */
export async function handleDone(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!pushReady(env)) return json(200, { skipped: 'not configured' })

  const me = await teamEmail(req, env)
  if (!me) return json(401, { error: 'Sign in first' })
  let id = ''
  try {
    id = String(((await req.json()) as { requestId?: unknown }).requestId ?? '')
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: 'Bad request id' })

  const [r] = await rest<RequestRow[]>(env, 'GET', `lead_requests?select=id,lead_id,from_email,body,done_at,done_by,done_notified_at&id=eq.${id}`)
  if (!r || !r.done_at || r.done_by?.toLowerCase() !== me) return json(403, { error: 'Not marked done by you' })
  if (r.from_email.toLowerCase() === me) return json(200, { skipped: 'your own request' })
  if (r.done_notified_at) return json(200, { skipped: 'already handled' })

  const claimed = await rest<unknown[]>(env, 'PATCH', `lead_requests?id=eq.${id}&done_notified_at=is.null`, { done_notified_at: new Date().toISOString() })
  if (!claimed.length) return json(200, { skipped: 'already handled' })

  const [[lead], [doer]] = await Promise.all([
    rest<{ name: string | null }[]>(env, 'GET', `leads?select=name&id=eq.${r.lead_id}`),
    rest<{ name: string | null }[]>(env, 'GET', `team_members?select=name&email=eq.${encodeURIComponent(me)}`),
  ])
  const who = doer?.name?.trim() || firstName(me)
  const name = clip(lead?.name, 120) || 'a lead'
  const pushed = await pushTo(env, [
    { email: r.from_email, alert: { title: `✅ ${who} did your request on ${name}`, body: clip(r.body, 180), url: `/?lead=${r.lead_id}`, tag: `done-${id}` } },
  ])
  return json(200, { pushed })
}

export default async (req: Request) => {
  try {
    return await handleDone(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

export const config = { path: '/api/notify-done' }
