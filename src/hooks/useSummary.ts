import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export const REFRESH_MINUTES = 5
const REFRESH_MS = REFRESH_MINUTES * 60 * 1000

// Parts of the dashboard that show the same numbers share one request when they ask at about the same time.
const recent = new Map<string, { at: number; body: Promise<unknown> }>()

async function fetchShared(path: string): Promise<unknown> {
  const had = recent.get(path)
  if (had && Date.now() - had.at < 10_000) return had.body
  const body = (async () => {
    const { data: s } = await supabase.auth.getSession()
    const res = await fetch(path, { headers: { Authorization: `Bearer ${s.session?.access_token ?? ''}` } })
    if (!res.ok) throw new Error(String(res.status))
    return res.json() as Promise<unknown>
  })()
  recent.set(path, { at: Date.now(), body })
  body.catch(() => recent.delete(path))
  return body
}

/**
 * Fetches one of the dashboard's summary endpoints as the signed-in person, then again every few
 * minutes while the tab is in view. If a later refresh fails, the last good numbers stay up.
 */
export function useSummary<T>(path: string) {
  const [data, setData] = useState<T | 'loading' | 'failed'>('loading')
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    let last = 0
    async function load() {
      last = Date.now()
      try {
        const body = (await fetchShared(path)) as T
        if (!active) return
        setData(body)
        setUpdatedAt(Date.now())
      } catch {
        if (active) setData((had) => (had === 'loading' ? 'failed' : had))
      }
    }
    // A hidden tab does not poll; coming back to it catches up straight away.
    const ifDue = () => {
      if (document.visibilityState === 'visible' && Date.now() - last >= REFRESH_MS - 1000) void load()
    }
    void load()
    const timer = setInterval(ifDue, REFRESH_MS)
    document.addEventListener('visibilitychange', ifDue)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', ifDue)
    }
  }, [path])

  return { data, updatedAt }
}
