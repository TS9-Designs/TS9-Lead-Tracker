import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { bandOf, defaultRate, type Lead, type ProgressEntry } from '../lib/leads'
import { fromRow, fromUpdateRow, supabase, toRow, type LeadRow, type UpdateRow } from '../lib/supabase'

export function useLeads(session: Session | null) {
  const [leads, setLeads] = useState<Lead[]>([])
  const [updates, setUpdates] = useState<ProgressEntry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const email = session?.user.email ?? null

  useEffect(() => {
    if (!session) return
    let active = true
    Promise.all([supabase.from('leads').select('*'), supabase.from('lead_updates').select('*')]).then(
      ([l, u]) => {
        if (!active) return
        if (l.error) setError(l.error.message)
        else setLeads((l.data as LeadRow[]).map(fromRow))
        // The progress log is optional until its table exists.
        if (!u.error) setUpdates((u.data as UpdateRow[]).map(fromUpdateRow))
        setLoaded(true)
      },
    )
    const channel = supabase
      .channel('tracker')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, (p) => {
        if (p.eventType === 'DELETE') {
          const id = (p.old as { id: string }).id
          setLeads((cur) => cur.filter((l) => l.id !== id))
        } else {
          const next = fromRow(p.new as LeadRow)
          setLeads((cur) =>
            cur.some((l) => l.id === next.id)
              ? cur.map((l) => (l.id === next.id ? next : l))
              : [...cur, next],
          )
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lead_updates' }, (p) => {
        if (p.eventType === 'DELETE') {
          const id = (p.old as { id: string }).id
          setUpdates((cur) => cur.filter((u) => u.id !== id))
        } else {
          const next = fromUpdateRow(p.new as UpdateRow)
          setUpdates((cur) => (cur.some((u) => u.id === next.id) ? cur : [...cur, next]))
        }
      })
      .subscribe()
    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [session])

  const update = useCallback(
    async (id: string, patch: Partial<Lead>) => {
      setLeads((cur) => cur.map((l) => (l.id === id ? { ...l, ...patch } : l)))
      const { error } = await supabase
        .from('leads')
        .update({ ...toRow(patch), updated_by: email, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) setError(`Could not save: ${error.message}`)
    },
    [email],
  )

  const add = useCallback(
    async (data: Pick<Lead, 'name' | 'leadDate' | 'source' | 'sizeText' | 'location'> & { band?: Lead['band']; email?: string; phone?: string }) => {
      const { error } = await supabase.from('leads').insert({
        ...toRow({
          ...data,
          band: data.band ?? bandOf(data.sizeText),
          stage: 'New lead',
          rate: defaultRate(data.source),
          payments: [],
          note: '',
          type: '',
          email: data.email ?? '',
          phone: data.phone ?? '',
        }),
        updated_by: email,
      })
      if (error) setError(`Could not add: ${error.message}`)
    },
    [email],
  )

  /** Save card order only. This is not activity on the lead, so it leaves "last updated" alone. */
  const reorder = useCallback(async (patches: { id: string; position: number }[]) => {
    const by = new Map(patches.map((x) => [x.id, x.position]))
    setLeads((cur) => cur.map((l) => (by.has(l.id) ? { ...l, position: by.get(l.id)! } : l)))
    const results = await Promise.all(patches.map((x) => supabase.from('leads').update({ position: x.position }).eq('id', x.id)))
    const failed = results.find((r) => r.error)
    if (failed?.error) setError(`Could not save the order: ${failed.error.message}`)
  }, [])

  const remove = useCallback(async (id: string) => {
    const { error } = await supabase.from('leads').delete().eq('id', id)
    if (error) setError(`Could not delete: ${error.message}`)
  }, [])

  const addUpdate = useCallback(
    async (leadId: string, body: string) => {
      const { data, error } = await supabase
        .from('lead_updates')
        .insert({ lead_id: leadId, body: body.trim(), author: email })
        .select()
        .single()
      if (error) setError(`Could not add the update: ${error.message}`)
      else {
        const next = fromUpdateRow(data as UpdateRow)
        setUpdates((cur) => (cur.some((u) => u.id === next.id) ? cur : [...cur, next]))
        // Touch the lead so "last updated" reflects the new entry.
        await supabase.from('leads').update({ updated_by: email, updated_at: new Date().toISOString() }).eq('id', leadId)
      }
    },
    [email],
  )

  const removeUpdate = useCallback(async (id: string) => {
    setUpdates((cur) => cur.filter((u) => u.id !== id))
    const { error } = await supabase.from('lead_updates').delete().eq('id', id)
    if (error) setError(`Could not remove the update: ${error.message}`)
  }, [])

  return { leads, updates, loaded, error, clearError: () => setError(null), update, add, reorder, remove, addUpdate, removeUpdate }
}
