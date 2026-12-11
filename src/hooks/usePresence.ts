import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export interface Seen {
  email: string
  lastSeen: string
}

const BEAT_MS = 5 * 60 * 1000
const REFRESH_MS = 60 * 1000

/**
 * Records that this person has the tracker open and returns when everyone else was last in.
 * Does nothing (and shows nobody) until the presence table exists.
 */
export function usePresence(session: Session | null): Seen[] {
  const [others, setOthers] = useState<Seen[]>([])
  const email = session?.user.email ?? null

  useEffect(() => {
    if (!email) return
    let active = true

    async function beat() {
      if (document.visibilityState !== 'visible') return
      await supabase.from('presence').upsert({ email, last_seen: new Date().toISOString() })
    }
    async function load() {
      const { data, error } = await supabase.from('presence').select('email,last_seen')
      if (!active || error || !data) return
      const next = data
        .filter((r) => r.email !== email)
        .map((r) => ({ email: r.email as string, lastSeen: r.last_seen as string }))
      // Keep the same list when nothing changed, so the tracker does not redraw every minute.
      setOthers((cur) => (sameSeen(cur, next) ? cur : next))
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void beat().then(load)
    }

    void beat().then(load)
    const beatTimer = setInterval(beat, BEAT_MS)
    const loadTimer = setInterval(load, REFRESH_MS)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      clearInterval(beatTimer)
      clearInterval(loadTimer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [email])

  return others
}

const sameSeen = (a: Seen[], b: Seen[]) =>
  a.length === b.length && a.every((s, i) => s.email === b[i].email && s.lastSeen === b[i].lastSeen)
