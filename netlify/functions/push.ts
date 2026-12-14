import { pushReady, pushTo } from '../lib/push'
import { json, rest, teamEmail, type Env } from '../lib/server'

/**
 * GET: the public key a device needs to turn alerts on, or configured: false.
 * POST: send the signed-in person a test alert on every device they turned alerts on for.
 */
export async function handlePush(req: Request, env: Env): Promise<Response> {
  if (!pushReady(env)) return json(200, { configured: false })
  if (req.method === 'GET') return json(200, { configured: true, publicKey: env.VAPID_PUBLIC_KEY })
  if (req.method !== 'POST') return json(405, { error: 'GET or POST only' })

  const email = await teamEmail(req, env)
  if (!email) return json(401, { error: 'Sign in first' })
  const devices = await rest<unknown[]>(env, 'GET', `push_subscriptions?select=endpoint&email=eq.${encodeURIComponent(email)}`)
  if (!devices.length) return json(200, { sent: 0 })
  const sent = await pushTo(env, [{ email, alert: { title: 'Alerts are on 🎉', body: "This is how requests, @ mentions and client payments will reach you.", url: '/', tag: 'test' } }])
  return json(200, { sent })
}

export default async (req: Request) => {
  try {
    return await handlePush(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

export const config = { path: '/api/push' }
