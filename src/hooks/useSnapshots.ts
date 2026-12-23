import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { ClaritySnapshot } from '../lib/clarity'
import { couldNot } from '../lib/errors'
import { supabase } from '../lib/supabase'

export interface SavedSnapshot {
  id: string
  importedAt: string
  importedBy: string | null
  data: ClaritySnapshot
}

interface Row {
  id: string
  imported_at: string
  imported_by: string | null
  data: ClaritySnapshot
}

/** Website traffic snapshots imported from Clarity, newest range first. Optional until the table exists. */
export function useSnapshots(session: Session | null) {
  const [snapshots, setSnapshots] = useState<SavedSnapshot[]>([])
  const [error, setError] = useState<string | null>(null)
  const email = session?.user.email ?? null

  const load = useCallback(
    () =>
      supabase
        .from('site_snapshots')
        .select('id, imported_at, imported_by, data')
        .order('range_end', { ascending: false })
        .then(({ data, error: e }) => {
          if (!e) setSnapshots((data as Row[]).map((r) => ({ id: r.id, importedAt: r.imported_at, importedBy: r.imported_by, data: r.data })))
        }),
    [],
  )

  useEffect(() => {
    if (session) void load()
  }, [session, load])

  /** Saves a snapshot; importing the same date range again replaces the earlier one. */
  const save = useCallback(
    async (data: ClaritySnapshot) => {
      const { error: e } = await supabase
        .from('site_snapshots')
        .upsert({ range_start: data.rangeStart, range_end: data.rangeEnd, data, imported_by: email, imported_at: new Date().toISOString() }, { onConflict: 'range_start,range_end' })
      if (e) {
        setError(couldNot('save the snapshot', e.message))
        return false
      }
      await load()
      return true
    },
    [email, load],
  )

  return { snapshots, save, error, clearError: () => setError(null) }
}
