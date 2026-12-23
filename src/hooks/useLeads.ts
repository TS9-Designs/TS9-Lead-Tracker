import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { bandOf, defaultRate, type Lead, type ProgressEntry } from '../lib/leads'
import { fromHistoryRow, undoPatch, type Deleted, type HistoryEntry } from '../lib/history'
import type { LeadRequest } from '../lib/requests'
import { fromRequestRow, fromRow, fromUpdateRow, supabase, toRow, type HistoryRow, type LeadRow, type RequestRow, type UpdateRow } from '../lib/supabase'
import { couldNot, reason } from '../lib/errors'

export function useLeads(session: Session | null) {
  const [leads, setLeads] = useState<Lead[]>([])
  const [updates, setUpdates] = useState<ProgressEntry[]>([])
  const [requests, setRequests] = useState<LeadRequest[]>([])
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const email = session?.user.email ?? null

  useEffect(() => {
    if (!session) return
    let active = true
    const load = () => Promise.all([
      supabase.from('leads').select('*'),
      supabase.from('lead_updates').select('*'),
      supabase.from('lead_requests').select('*'),
      supabase.from('lead_history').select('*').order('changed_at', { ascending: false }).limit(2000),
    ]).then(
      ([l, u, r, h]) => {
        if (!active) return
        if (l.error) setError(couldNot('load the leads', l.error.message))
        else setLeads((l.data as LeadRow[]).map(fromRow))
        // The progress log is optional until its table exists.
        if (!u.error) setUpdates((u.data as UpdateRow[]).map(fromUpdateRow))
        // Requests are optional until their table exists.
        if (!r.error) setRequests((r.data as RequestRow[]).map(fromRequestRow))
        // History is optional until its table exists.
        if (!h.error) setHistory((h.data as HistoryRow[]).map(fromHistoryRow))
        setLoaded(true)
      },
    )
    void load()
    let joined = false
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
          setUpdates((cur) => (cur.some((u) => u.id === next.id) ? cur.map((u) => (u.id === next.id ? next : u)) : [...cur, next]))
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
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'lead_history' }, (p) => {
        const next = fromHistoryRow(p.new as HistoryRow)
        setHistory((cur) => (cur.some((e) => e.id === next.id) ? cur : [next, ...cur]))
      })
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        // Rejoining after a dropped connection (sleep, bad signal): changes sent meanwhile were missed, so reload.
        if (joined) void load()
        joined = true
      })
    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [session])

  const update = useCallback(
    async (id: string, patch: Partial<Lead>) => {
      let before: Partial<Lead> = {}
      setLeads((cur) =>
        cur.map((l) => {
          if (l.id !== id) return l
          before = Object.fromEntries(Object.keys(patch).map((k) => [k, l[k as keyof Lead]]))
          return { ...l, ...patch }
        }),
      )
      const { error } = await supabase
        .from('leads')
        .update({ ...toRow(patch), updated_by: email, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) {
        // Put back what was there, so the screen never shows a change that was not saved.
        setLeads((cur) => cur.map((l) => (l.id === id ? { ...l, ...before } : l)))
        setError(couldNot('save', error.message))
      } else if ('payments' in patch) {
        // Tell the rest of the team when a client pays. The server works out whether anything new came in.
        const { data: s } = await supabase.auth.getSession()
        if (s.session)
          void fetch('/api/notify-payment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` },
            body: JSON.stringify({ leadId: id }),
          }).catch(() => {})
      }
    },
    [email],
  )

  const add = useCallback(
    async (data: Pick<Lead, 'name' | 'leadDate' | 'source' | 'sizeText' | 'location'> & { band?: Lead['band']; email?: string; phone?: string }) => {
      const { data: row, error } = await supabase.from('leads').insert({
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
      }).select().single()
      if (error) {
        setError(couldNot('add', error.message))
        return false
      }
      // Show it now rather than waiting for the live update, which may never come on a bad connection.
      const next = fromRow(row as LeadRow)
      setLeads((cur) => (cur.some((l) => l.id === next.id) ? cur : [...cur, next]))
      return true
    },
    [email],
  )

  /** Save card order only. This is not activity on the lead, so it leaves "last updated" alone. */
  const reorder = useCallback(async (patches: { id: string; position: number }[]) => {
    const by = new Map(patches.map((x) => [x.id, x.position]))
    const before = new Map<string, number | null>()
    setLeads((cur) =>
      cur.map((l) => {
        if (!by.has(l.id)) return l
        before.set(l.id, l.position)
        return { ...l, position: by.get(l.id)! }
      }),
    )
    const results = await Promise.all(patches.map((x) => supabase.from('leads').update({ position: x.position }).eq('id', x.id)))
    const failed = results.find((r) => r.error)
    if (failed?.error) {
      setLeads((cur) => cur.map((l) => (before.has(l.id) ? { ...l, position: before.get(l.id)! } : l)))
      setError(couldNot('save the order', failed.error.message))
    }
  }, [])

  /** Resolves true once deleted. */
  const remove = useCallback(async (id: string) => {
    const { error } = await supabase.from('leads').delete().eq('id', id)
    if (error) {
      setError(couldNot('delete', error.message))
      return false
    }
    setLeads((cur) => cur.filter((l) => l.id !== id))
    return true
  }, [])

  const addUpdate = useCallback(
    async (leadId: string, body: string) => {
      const { data, error } = await supabase
        .from('lead_updates')
        .insert({ lead_id: leadId, body: body.trim(), author: email })
        .select()
        .single()
      if (error) {
        setError(couldNot('add the update', error.message))
        return false
      }
      const next = fromUpdateRow(data as UpdateRow)
      setUpdates((cur) => (cur.some((u) => u.id === next.id) ? cur : [...cur, next]))
      // Touch the lead so "last updated" reflects the new entry.
      await supabase.from('leads').update({ updated_by: email, updated_at: new Date().toISOString() }).eq('id', leadId)
      return true
    },
    [email],
  )

  /** Change the text of an update. The database only lets its author do it. */
  const editUpdate = useCallback(async (id: string, body: string) => {
    let before: ProgressEntry | undefined
    const editedAt = new Date().toISOString()
    setUpdates((cur) =>
      cur.map((u) => {
        if (u.id !== id) return u
        before = u
        return { ...u, body: body.trim(), editedAt }
      }),
    )
    const { data, error } = await supabase.from('lead_updates').update({ body: body.trim(), edited_at: editedAt }).eq('id', id).select('id')
    if (error || !data?.length) {
      setUpdates((cur) => cur.map((u) => (u.id === id && before ? before : u)))
      setError(error ? couldNot('change the update', error.message) : 'Could not change the update. Only the person who wrote it can.')
      return false
    }
    return true
  }, [])

  const removeUpdate = useCallback(async (id: string) => {
    let removed: ProgressEntry | undefined
    setUpdates((cur) => {
      removed = cur.find((u) => u.id === id) ?? removed
      return cur.filter((u) => u.id !== id)
    })
    const { error } = await supabase.from('lead_updates').delete().eq('id', id)
    if (error) {
      setUpdates((cur) => (removed && !cur.some((u) => u.id === id) ? [...cur, removed] : cur))
      setError(couldNot('remove the update', error.message))
    }
  }, [])

  const ask = useCallback(
    async (leadId: string, to: string, body: string) => {
      if (!email) return
      const { data, error } = await supabase
        .from('lead_requests')
        .insert({ lead_id: leadId, from_email: email, to_email: to, body: body.trim() })
        .select()
        .single()
      if (error) setError(couldNot('send the request', error.message))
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
      let before: LeadRequest | undefined
      setRequests((cur) =>
        cur.map((r) => {
          if (r.id !== id) return r
          before = r
          return { ...r, doneAt, doneBy: done ? email : null }
        }),
      )
      const { error } = await supabase.from('lead_requests').update({ done_at: doneAt, done_by: done ? email : null }).eq('id', id)
      if (error) {
        setRequests((cur) => cur.map((r) => (r.id === id && before ? before : r)))
        setError(couldNot('update the request', error.message))
      } else if (done) {
        // Tell whoever asked. The server checks it was someone else's request, and tells them only once.
        const { data: s } = await supabase.auth.getSession()
        if (s.session)
          void fetch('/api/notify-done', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` },
            body: JSON.stringify({ requestId: id }),
          }).catch(() => {})
      }
    },
    [email],
  )

  /** Put back what a change replaced. Undoing is itself a change, so it shows in the history too. */
  const undo = useCallback(
    async (entry: HistoryEntry) => {
      const lead = leads.find((l) => l.id === entry.leadId)
      const patch = undoPatch(entry, lead)
      if (lead && patch) await update(lead.id, patch)
    },
    [leads, update],
  )

  /** Bring back a deleted lead as it was, with its progress notes and requests. */
  const restore = useCallback(
    async ({ row, updates: notes, requests: asked }: Deleted) => {
      const { data, error } = await supabase
        .from('leads')
        .insert({ ...row, updated_by: email, updated_at: new Date().toISOString() })
        .select()
        .single()
      if (error) {
        setError(couldNot('bring it back', error.message))
        return
      }
      const next = fromRow(data as LeadRow)
      setLeads((cur) => (cur.some((l) => l.id === next.id) ? cur : [...cur, next]))
      if (notes.length) {
        const { data: saved, error: notesError } = await supabase.from('lead_updates').insert(notes).select()
        if (notesError) setError(`The lead is back, but its progress notes could not be. ${reason(notesError.message)}`)
        else {
          const back = (saved as UpdateRow[]).map(fromUpdateRow)
          setUpdates((cur) => [...cur, ...back.filter((u) => !cur.some((c) => c.id === u.id))])
        }
      }
      if (asked.length) {
        const { data: saved, error: askedError } = await supabase.from('lead_requests').insert(asked).select()
        if (askedError) setError(`The lead is back, but its requests could not be. ${reason(askedError.message)}`)
        else {
          const back = (saved as RequestRow[]).map(fromRequestRow)
          setRequests((cur) => [...cur, ...back.filter((r) => !cur.some((c) => c.id === r.id))])
        }
      }
    },
    [email],
  )

  return { leads, updates, requests, history, undo, restore, ask, resolve, loaded, error, clearError: () => setError(null), update, add, reorder, remove, addUpdate, editUpdate, removeUpdate }
}
