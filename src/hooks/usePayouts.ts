import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fromPayoutRow, type Payout, type PayoutRow } from '../lib/bonus'
import { couldNot } from '../lib/errors'

/** Bonus payouts, kept up to date as either person records or removes one. Empty if the table isn't there yet. */
export function usePayouts(enabled = true) {
  const [payouts, setPayouts] = useState<Payout[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    let active = true
    void supabase
      .from('bonus_payouts')
      .select('*')
      .order('paid_on', { ascending: false })
      .then(({ data }) => {
        if (!active) return
        setPayouts(((data ?? []) as PayoutRow[]).map(fromPayoutRow))
        setLoaded(true)
      })
    const channel = supabase
      // Its own name, as the bonus card and the bell each listen.
      .channel(`bonus-payouts-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bonus_payouts' }, (p) => {
        if (p.eventType === 'DELETE') {
          const id = (p.old as { id: string }).id
          setPayouts((cur) => cur.filter((x) => x.id !== id))
        } else {
          const next = fromPayoutRow(p.new as PayoutRow)
          setPayouts((cur) => (cur.some((x) => x.id === next.id) ? cur : [next, ...cur]))
        }
      })
      .subscribe()
    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [enabled])

  const record = useCallback(async (amount: number, paidOn: string, note: string) => {
    const { data, error } = await supabase.from('bonus_payouts').insert({ amount, paid_on: paidOn, note: note.trim() }).select().single()
    if (error) {
      setError(couldNot('record the payout', error.message))
      return false
    }
    const next = fromPayoutRow(data as PayoutRow)
    setPayouts((cur) => (cur.some((x) => x.id === next.id) ? cur : [next, ...cur]))
    setError(null)
    // Tell the other side: the person earning the bonus, or the owner when the earner records it. The server checks
    // the payout and sends each one once.
    const { data: s } = await supabase.auth.getSession()
    if (s.session)
      void fetch('/api/notify-payout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` },
        body: JSON.stringify({ payoutId: next.id }),
      }).catch(() => {})
    return true
  }, [])

  const remove = useCallback(async (id: string) => {
    const { data, error } = await supabase.from('bonus_payouts').delete().eq('id', id).select('id')
    if (error || !data?.length) setError(error ? couldNot('remove the payout', error.message) : 'You can only remove payouts you recorded.')
    else setPayouts((cur) => cur.filter((x) => x.id !== id))
  }, [])

  const sorted = [...payouts].sort((a, b) => b.paidOn.localeCompare(a.paidOn) || b.createdAt.localeCompare(a.createdAt))
  return { payouts: sorted, loaded, error, record, remove }
}
