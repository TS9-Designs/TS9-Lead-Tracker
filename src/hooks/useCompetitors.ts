import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { changedFacts, type Competitor, type CompetitorChange, type Facts, type Field } from '../lib/competitors'
import { couldNot } from '../lib/errors'
import { supabase } from '../lib/supabase'

interface Row {
  id: string
  name: string
  domain: string
  position: number
  ours: boolean
  mep: string
  full_set: string
  turnaround: string
  coverage: string
  quote: string
  pages: string[]
  page_status: Competitor['pageStatus']
  page_note: string | null
  page_changed_at: string | null
  checked_at: string | null
  updated_at: string
  updated_by: string | null
}

interface ChangeRow {
  id: string
  competitor_id: string
  field: Field
  old_value: string
  new_value: string
  changed_at: string
  changed_by: string | null
}

const fromRow = (r: Row): Competitor => ({
  id: r.id,
  name: r.name,
  domain: r.domain,
  position: r.position,
  ours: r.ours,
  mep: r.mep,
  full_set: r.full_set,
  turnaround: r.turnaround,
  coverage: r.coverage,
  quote: r.quote,
  pages: r.pages,
  pageStatus: r.page_status,
  pageNote: r.page_note,
  pageChangedAt: r.page_changed_at,
  checkedAt: r.checked_at,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
})

/** Competitors and the past week's edits to their facts. Optional until the table exists. */
export function useCompetitors(session: Session | null) {
  const [competitors, setCompetitors] = useState<Competitor[]>([])
  const [changes, setChanges] = useState<CompetitorChange[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const email = session?.user.email ?? null

  const load = useCallback(() => {
    const since = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()
    return Promise.all([
      supabase.from('competitors').select('*').order('position'),
      supabase.from('competitor_changes').select('*').gte('changed_at', since).order('changed_at', { ascending: false }),
    ]).then(([c, ch]) => {
      if (!c.error) setCompetitors((c.data as Row[]).map(fromRow))
      if (!ch.error)
        setChanges(
          (ch.data as ChangeRow[]).map((r) => ({ id: r.id, competitorId: r.competitor_id, field: r.field, oldValue: r.old_value, newValue: r.new_value, changedAt: r.changed_at, changedBy: r.changed_by })),
        )
      setLoaded(true)
    })
  }, [])

  useEffect(() => {
    if (session) void load()
  }, [session, load])

  /** Saves edited facts and keeps a record of each one that changed. */
  const save = useCallback(
    async (c: Competitor, next: Facts) => {
      const diff = changedFacts(c, next)
      if (!diff.length) return true
      const patch = Object.fromEntries(diff.map((d) => [d.field, d.newValue]))
      const { error: e } = await supabase
        .from('competitors')
        .update({ ...patch, updated_at: new Date().toISOString(), updated_by: email })
        .eq('id', c.id)
      if (e) {
        setError(couldNot('save the change', e.message))
        return false
      }
      const { error: e2 } = await supabase
        .from('competitor_changes')
        .insert(diff.map((d) => ({ competitor_id: c.id, field: d.field, old_value: d.oldValue, new_value: d.newValue, changed_by: email })))
      if (e2) setError(couldNot('keep a record of the change', e2.message))
      await load()
      return true
    },
    [email, load],
  )

  return { competitors, changes, loaded, save, error, clearError: () => setError(null) }
}
