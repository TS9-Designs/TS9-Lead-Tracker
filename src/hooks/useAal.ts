import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export interface Aal {
  current: string | null
  next: string | null
}

/**
 * How strongly this sign-in is verified. aal2 means a code from an authenticator app has been entered.
 * `aal` is null while checking; call `refresh` after enrolling or verifying a code.
 */
export function useAal(session: Session | null) {
  const [aal, setAal] = useState<Aal | null>(null)
  const userId = session?.user.id ?? null

  const refresh = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setAal(error || !data ? { current: null, next: null } : { current: data.currentLevel, next: data.nextLevel })
  }, [])

  useEffect(() => {
    if (!userId) {
      setAal(null)
      return
    }
    void refresh()
  }, [userId, refresh])

  return { aal, refresh }
}
