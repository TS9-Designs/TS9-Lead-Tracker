import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { SmsPlan } from '../lib/texts'
import { couldNot } from '../lib/errors'

/** The team's SMS plan: null until set, 'loading' at first, 'missing' if its table isn't there yet. */
export function useSmsPlan() {
  const [plan, setPlan] = useState<SmsPlan | null | 'loading' | 'missing'>('loading')

  useEffect(() => {
    let active = true
    void supabase
      .from('sms_plan')
      .select('credits, renew_day')
      .then(({ data, error }) => {
        if (!active) return
        const row = (data as { credits: number; renew_day: number }[] | null)?.[0]
        setPlan(error ? 'missing' : row ? { credits: row.credits, renewDay: row.renew_day } : null)
      })
    return () => {
      active = false
    }
  }, [])

  /** Returns an error to show, or null once saved. */
  const save = useCallback(async (next: SmsPlan) => {
    const { error } = await supabase
      .from('sms_plan')
      .upsert({ id: 1, credits: next.credits, renew_day: next.renewDay, updated_at: new Date().toISOString() })
    if (error) return couldNot('save the plan', error.message)
    setPlan(next)
    return null
  }, [])

  return { plan, save }
}
