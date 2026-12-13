import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Names } from '../lib/team'

/** Everyone's chosen name, and a way to change your own. Empty until the names migration has run. */
export function useNames(me: string | null) {
  const [names, setNames] = useState<Names>({})

  useEffect(() => {
    if (!me) return
    let active = true
    supabase
      .from('team_members')
      .select('email, name')
      .then(({ data, error }) => {
        if (!active || error) return
        setNames(Object.fromEntries((data as { email: string; name: string | null }[]).filter((r) => r.name).map((r) => [r.email.toLowerCase(), r.name!])))
      })
    return () => {
      active = false
    }
  }, [me])

  /** Returns an error to show, or null once saved. An empty name goes back to the default. */
  const setMyName = useCallback(
    async (name: string) => {
      if (!me) return null
      const key = me.toLowerCase()
      const clean = name.trim().slice(0, 40)
      const { error } = await supabase.from('team_members').update({ name: clean || null }).eq('email', key)
      if (error) return `Could not save your name: ${error.message}`
      setNames((cur) => {
        const next = { ...cur }
        if (clean) next[key] = clean
        else delete next[key]
        return next
      })
      return null
    },
    [me],
  )

  return { names, setMyName }
}
