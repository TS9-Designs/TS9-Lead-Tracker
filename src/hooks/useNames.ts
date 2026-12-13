import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Member, Names, Role } from '../lib/team'

/** Everyone on the team with their chosen name and role, and a way to change your own name. */
export function useNames(me: string | null) {
  const [names, setNames] = useState<Names>({})
  const [members, setMembers] = useState<Member[]>([])

  useEffect(() => {
    if (!me) return
    let active = true
    type Row = { email: string; name?: string | null; role?: Role | null }
    const read = async () => {
      // Roles and names arrive with later migrations; read what exists so far.
      for (const columns of ['email, name, role', 'email, name', 'email']) {
        const { data, error } = await supabase.from('team_members').select(columns)
        if (!error) return data as unknown as Row[]
      }
      return null
    }
    void read().then((rows) => {
      if (!active || !rows) return
      setMembers(rows.map((r) => ({ email: r.email.toLowerCase(), role: r.role ?? null })))
      setNames(Object.fromEntries(rows.filter((r) => r.name).map((r) => [r.email.toLowerCase(), r.name!])))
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

  return { names, members, setMyName }
}
