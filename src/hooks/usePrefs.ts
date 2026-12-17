import { useCallback, useState } from 'react'

export const SECTIONS = {
  ads: 'Meta ads',
  email: 'Mailchimp',
  texts: 'Leads from texts',
  latest: 'Latest leads',
  calls: 'Calls coming up',
} as const

export type Section = keyof typeof SECTIONS

export interface Prefs {
  startView: 'home' | 'month'
  hidden: Section[]
}

const KEY = 'ts9-prefs'
// The board has always kept this one under its own key.

const read = (): Prefs => {
  const prefs: Prefs = { startView: 'home', hidden: [] }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>
    if (saved.startView === 'month') prefs.startView = 'month'
    if (Array.isArray(saved.hidden)) prefs.hidden = saved.hidden.filter((s) => s in SECTIONS)
  } catch { /* storage blocked or garbled: use the defaults */ }
  return prefs
}

/** How each person likes their tracker, remembered on this device. */
export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(read)

  const change = useCallback((patch: Partial<Prefs>) => {
    // Re-read so a change made on the board since this loaded is not overwritten.
    const next = { ...read(), ...patch }
    try {
      localStorage.setItem(KEY, JSON.stringify({ startView: next.startView, hidden: next.hidden }))
    } catch { /* ignore */ }
    setPrefs(next)
  }, [])

  const refresh = useCallback(() => setPrefs(read()), [])

  return { prefs, change, refresh }
}
