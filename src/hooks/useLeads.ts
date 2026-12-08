import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { bandOf, defaultRate, type Lead, type ProgressEntry } from '../lib/leads'
import type { LeadRequest } from '../lib/requests'
import { fromRequestRow, fromRow, fromUpdateRow, supabase, toRow, type LeadRow, type RequestRow, type UpdateRow } from '../lib/supabase'

export function useLeads(session: Session | null) {
  const [leads, setLeads] = useState<Lead[]>([])
  const [updates, setUpdates] = useState<ProgressEntry[]>([])
  const [requests, setRequests] = useState<LeadRequest[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const email = session?.user.email ?? null

  useEffect(() => {
    if (!session) return
    let active = true
    Promise.all([supabase.from('leads').select('*'), supabase.from('lead_updates').select('*'), supabase.from('lead_requests').select('*')]).then(
      ([l, u, r]) => {
        if (!active) return
        if (l.error) setError(l.error.message)
        else setLeads((l.data as LeadRow[]).map(fromRow))
        // The progress log is optional until its table exists.
        if (!u.error) setUpdates((u.data as UpdateRow[]).map(fromUpdateRow))
        // Requests are optional until their table exists.
        if (!r.error) setRequests((r.data as RequestRow[]).map(fromRequestRow))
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lead_requests' }, (p) => {
        if (p.eventType === 'DELETE') {
          const id = (p.old as { id: string }).id
          setRequests((cur) => cur.filter((r) => r.id !== id))
        } else {
          const next = fromRequestRow(p.new as RequestRow)
          setRequests((cur) => (cur.some((r) => r.id === next.id) ? cur.map((r) => (r.id === next.id ? next : r)) : [...cur, next]))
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

  const ask = useCallback(
    async (leadId: string, to: string, body: string) => {
      if (!email) return
      const { data, error } = await supabase
        .from('lead_requests')
        .insert({ lead_id: leadId, from_email: email, to_email: to, body: body.trim() })
        .select()
        .single()
      if (error) setError(`Could not send the request: ${error.message}`)
      else {
        const next = fromRequestRow(data as RequestRow)
        setRequests((cur) => (cur.some((r) => r.id === next.id) ? cur : [...cur, next]))
        // Email the other person. If this fails the request still shows in the tracker.
        const { data: s } = await supabase.auth.getSession()
        if (s.session)
          void fetch('/api/notify-request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` },
            body: JSON.stringify({ requestId: next.id }),
          }).catch(() => {})
      }
    },
    [email],
  )

  const resolve = useCallback(
    async (id: string, done: boolean) => {
      const doneAt = done ? new Date().toISOString() : null
      setRequests((cur) => cur.map((r) => (r.id === id ? { ...r, doneAt, doneBy: done ? email : null } : r)))
      const { error } = await supabase.from('lead_requests').update({ done_at: doneAt, done_by: done ? email : null }).eq('id', id)
      if (error) setError(`Could not update the request: ${error.message}`)
    },
    [email],
  )

  return { leads, updates, requests, ask, resolve, loaded, error, clearError: () => setError(null), update, add, reorder, remove, addUpdate, removeUpdate }
}
