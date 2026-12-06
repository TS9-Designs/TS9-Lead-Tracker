import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { bandOf, defaultRate, type Lead } from '../lib/leads'
import { fromRow, supabase, toRow, type LeadRow } from '../lib/supabase'

export function useLeads(session: Session | null) {
  const [leads, setLeads] = useState<Lead[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const email = session?.user.email ?? null

  useEffect(() => {
    if (!session) return
    let active = true
    supabase
      .from('leads')
      .select('*')
      .then(({ data, error }) => {
        if (!active) return
        if (error) setError(error.message)
        else setLeads((data as LeadRow[]).map(fromRow))
        setLoaded(true)
      })
    const channel = supabase
      .channel('leads')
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
    async (data: Pick<Lead, 'name' | 'leadDate' | 'source' | 'sizeText' | 'location'> & { band?: Lead['band'] }) => {
      const { error } = await supabase.from('leads').insert({
        ...toRow({
          ...data,
          band: data.band ?? bandOf(data.sizeText),
          stage: 'New lead',
          rate: defaultRate(data.source),
          payments: [],
          note: '',
          type: '',
        }),
        updated_by: email,
      })
      if (error) setError(`Could not add: ${error.message}`)
    },
    [email],
  )

  const remove = useCallback(async (id: string) => {
    const { error } = await supabase.from('leads').delete().eq('id', id)
    if (error) setError(`Could not delete: ${error.message}`)
  }, [])

  return { leads, loaded, error, clearError: () => setError(null), update, add, remove }
}
