import { useCallback, useEffect, useState } from 'react'
import { navigate } from '../lib/router'
import { supabase } from '../lib/supabase'
import { couldNot } from '../lib/errors'

/**
 * install: an iPhone or iPad in the browser, which only allows alerts once the tracker is on the Home Screen.
 * unsupported: a browser with no alerts at all. unconfigured: the site has no keys for alerts yet.
 */
export type PushState = 'loading' | 'install' | 'unsupported' | 'unconfigured' | 'blocked' | 'off' | 'on'

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const key = (base64: string) => {
  const raw = atob((base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function save(sub: PushSubscription, email: string) {
  const json = sub.toJSON()
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ endpoint: sub.endpoint, email: email.toLowerCase(), p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' })
  return error
}

async function token() {
  const { data } = await supabase.auth.getSession()
  return data.session?.access_token ?? ''
}

/** Phone alerts on this device: whether they're on, and turning them on, off or testing them. */
export function usePush(email: string | null) {
  const [state, setState] = useState<PushState>('loading')
  const [publicKey, setPublicKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!email) return
    if (!supported()) {
      // State set after a tick, like the other branches, so the first render is always 'loading'.
      void Promise.resolve().then(() => setState(isApple() ? 'install' : 'unsupported'))
      return
    }
    let active = true
    // Tapping an alert while the tracker is open: the service worker asks it to open the lead.
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; url?: string } | null
      if (data?.type === 'open' && data.url) navigate(data.url, { state: { overlay: true } })
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    void (async () => {
      const [reg, config] = await Promise.all([
        navigator.serviceWorker.register('/sw.js'),
        fetch('/api/push')
          .then((r) => r.json() as Promise<{ publicKey?: string }>)
          .catch((): { publicKey?: string } => ({})),
      ])
      const sub = await reg.pushManager.getSubscription()
      if (!active) return
      setPublicKey(config.publicKey ?? null)
      if (sub) {
        // Saved again in case it was turned on before signing in as someone else, or before the table existed.
        void save(sub, email)
        setState('on')
      } else setState(!config.publicKey ? 'unconfigured' : Notification.permission === 'denied' ? 'blocked' : 'off')
    })().catch(() => active && setState('unsupported'))
    return () => {
      active = false
      navigator.serviceWorker.removeEventListener('message', onMessage)
    }
  }, [email])

  const turnOn = useCallback(async () => {
    if (!email || !publicKey) return
    setBusy(true)
    setError(null)
    try {
      // Asked here, from the tap: iPhones only allow it then.
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'blocked' : 'off')
        return
      }
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(publicKey) })
      const failed = await save(sub, email)
      if (failed) {
        await sub.unsubscribe()
        setError(couldNot('turn alerts on', failed.message))
        return
      }
      setState('on')
    } catch (e) {
      setError(couldNot('turn alerts on', (e as Error).message))
    } finally {
      setBusy(false)
    }
  }, [email, publicKey])

  const turnOff = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
        await sub.unsubscribe()
      }
      setState('off')
    } catch (e) {
      setError(couldNot('turn alerts off', (e as Error).message))
    } finally {
      setBusy(false)
    }
  }, [])

  /**
   * Before signing out: stop this device getting the account's alerts. The phone drops its address even if the
   * database can't be reached, so the push service turns the old row away and the server forgets it.
   */
  const forget = useCallback(async () => {
    if (!supported()) return
    try {
      const reg = await navigator.serviceWorker.getRegistration()
      const sub = await reg?.pushManager.getSubscription()
      if (!sub) return
      try {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
      } finally {
        await sub.unsubscribe()
      }
    } catch {
      // Signing out goes ahead whatever happens here.
    }
  }, [])

  const test = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/push', { method: 'POST', headers: { Authorization: `Bearer ${await token()}` } })
      const body = (await res.json().catch(() => ({}))) as { sent?: number }
      if (!res.ok || !body.sent) setError('The test alert did not go out. Turn alerts off and on again, then try once more.')
      return !!body.sent
    } finally {
      setBusy(false)
    }
  }, [])

  return { state, busy, error, turnOn, turnOff, test, forget }
}
