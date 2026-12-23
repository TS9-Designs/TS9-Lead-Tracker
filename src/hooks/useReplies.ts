import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { couldNot } from '../lib/errors'
import { fromReplyRow, type ReplyRow, type SmsReply } from '../lib/replies'
import { supabase } from '../lib/supabase'

/** Text replies from the Mailchimp inbox, kept current as they arrive. Optional until its table exists. */
export function useReplies(session: Session | null) {
  const [replies, setReplies] = useState<SmsReply[]>([])
  const [error, setError] = useState<string | null>(null)
  const email = session?.user.email ?? null

  useEffect(() => {
    if (!session) return
    let active = true
    const load = () =>
      supabase
        .from('sms_replies')
        .select('*')
        .order('received_at', { ascending: false })
        .limit(500)
        .then(({ data, error: e }) => {
          if (active && !e) setReplies((data as ReplyRow[]).map(fromReplyRow))
        })
    void load()
    let joined = false
    const channel = supabase
      .channel('replies')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sms_replies' }, (p) => {
        if (p.eventType === 'DELETE') {
          const id = (p.old as { id: string }).id
          setReplies((cur) => cur.filter((r) => r.id !== id))
        } else {
          const next = fromReplyRow(p.new as ReplyRow)
          setReplies((cur) => (cur.some((r) => r.id === next.id) ? cur.map((r) => (r.id === next.id ? next : r)) : [next, ...cur]))
        }
      })
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        if (joined) void load()
        joined = true
      })
    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [session])

  const patch = useCallback(async (id: string, change: Partial<ReplyRow>, local: Partial<SmsReply>, what: string) => {
    let before: SmsReply | undefined
    setReplies((cur) => cur.map((r) => (r.id === id ? ((before = r), { ...r, ...local }) : r)))
    const { error: e } = await supabase.from('sms_replies').update(change).eq('id', id)
    if (e) {
      setReplies((cur) => cur.map((r) => (r.id === id && before ? before : r)))
      setError(couldNot(what, e.message))
      return false
    }
    return true
  }, [])

  const handle = useCallback(
    (id: string, done: boolean) => {
      const at = done ? new Date().toISOString() : null
      return patch(id, { handled_at: at, handled_by: done ? email : null }, { handledAt: at, handledBy: done ? email : null }, 'update the reply')
    },
    [patch, email],
  )

  /** Place a reply on a lead by hand. Later replies in the same conversation then follow it. */
  const link = useCallback(
    (id: string, leadId: string) => patch(id, { lead_id: leadId, match: 'thread', candidate_ids: [] }, { leadId, match: 'thread', candidateIds: [] }, 'place the reply'),
    [patch],
  )

  return { replies, handle, link, error, clearError: () => setError(null) }
}
