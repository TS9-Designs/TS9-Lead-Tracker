import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const KEY = 'ts9-notifications-seen'
const later = (a: string | null, b: string | null) => (!a ? b : !b ? a : Date.parse(a) >= Date.parse(b) ? a : b)
const local = () => {
  try { return localStorage.getItem(KEY) } catch { return null }
}
const keep = (at: string) => {
  try { localStorage.setItem(KEY, at) } catch { /* storage blocked */ }
}

/**
 * When `email` last opened their notifications, saved to their account so the count matches on every device,
 * and on this device in case the table isn't there yet. The first time, everything before now counts as seen.
 */
export function useSeen(email: string | null) {
  const [seenAt, setSeenAt] = useState<string | null>(null)

  const load = useCallback(() => {
    if (!email) return
    void supabase
      .from('notification_reads')
      .select('seen_at')
      .eq('email', email.toLowerCase())
      .maybeSingle()
      .then(({ data }) => {
        const at = later((data as { seen_at: string } | null)?.seen_at ?? null, local()) ?? new Date().toISOString()
        keep(at)
        setSeenAt((cur) => later(cur, at))
      })
  }, [email])

  useEffect(() => {
    load()
    // Read on the other device while this one sat in the background.
    const onShow = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  /** `newest` is the latest notice shown, in case the server's clock runs ahead of this device's. */
  const markSeen = useCallback((newest?: string) => {
    if (!email) return
    const at = later(new Date().toISOString(), newest ?? null)!
    keep(at)
    setSeenAt(at)
    // A query only runs once something waits on it. If it fails, this device still remembers.
    void supabase.from('notification_reads').upsert({ email: email.toLowerCase(), seen_at: at }).then(() => {})
  }, [email])

  return { seenAt, markSeen }
}
