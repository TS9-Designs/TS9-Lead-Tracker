import { sendNotification, type PushSubscription, type RequestOptions } from 'web-push'
import { rest, type Env } from './server'

export interface Alert {
  title: string
  body: string
  /** Where tapping it goes, e.g. /?lead=<id>. */
  url: string
  /** Alerts with the same tag replace each other instead of piling up. */
  tag: string
}

interface Subscription { endpoint: string; email: string; p256dh: string; auth: string }
type Send = (sub: PushSubscription, payload: string, options: RequestOptions) => Promise<unknown>

export const pushReady = (env: Env) => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.SUPABASE_URL && env.SUPABASE_SECRET_KEY)

/**
 * Sends an alert to every device each person turned alerts on for, and forgets devices the push service says
 * are gone. Never throws: an alert that fails must not stop the email that goes with it. Returns how many went.
 */
export async function pushTo(env: Env, alerts: { email: string; alert: Alert }[], send?: Send): Promise<number> {
  if (!pushReady(env) || !alerts.length) return 0
  try {
    // Looked up in here, so even a broken library can't take the email down with it.
    const deliver = send ?? sendNotification
    const emails = [...new Set(alerts.map((a) => a.email.toLowerCase()))]
    const list = emails.map((e) => `"${e.replace(/"/g, '')}"`).join(',')
    const subs = await rest<Subscription[]>(env, 'GET', `push_subscriptions?select=endpoint,email,p256dh,auth&email=in.(${encodeURIComponent(list)})`)
    const options: RequestOptions = {
      vapidDetails: { subject: env.VAPID_SUBJECT || (env.APP_URL ?? 'https://tracker.ts9designs.com'), publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY! },
      TTL: 24 * 3600,
      urgency: 'high',
    }
    const results = await Promise.all(
      subs.map(async (s) => {
        const alert = alerts.find((a) => a.email.toLowerCase() === s.email.toLowerCase())!.alert
        try {
          await deliver({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(alert), options)
          return 1
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode
          // The person turned alerts off on that device, or removed the app.
          if (status === 404 || status === 410) await rest(env, 'DELETE', `push_subscriptions?endpoint=eq.${encodeURIComponent(s.endpoint)}`, undefined, 'return=minimal')
          else console.error('Push failed', status, (e as Error).message)
          return 0
        }
      }),
    )
    return results.reduce<number>((a, b) => a + b, 0)
  } catch (e) {
    console.error('Push failed', e)
    return 0
  }
}
