import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/** Fetches one of the dashboard's summary endpoints as the signed-in person. */
export function useSummary<T>(path: string) {
  const [data, setData] = useState<T | 'loading' | 'failed'>('loading')
  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const { data: s } = await supabase.auth.getSession()
        const res = await fetch(path, { headers: { Authorization: `Bearer ${s.session?.access_token ?? ''}` } })
        if (!res.ok) throw new Error(String(res.status))
        const body = (await res.json()) as T
        if (active) setData(body)
      } catch {
        if (active) setData('failed')
      }
    })()
    return () => {
      active = false
    }
  }, [path])
  return data
}
