import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export interface Aal {
  current: string | null
  next: string | null
}

/** Ask Supabase how strongly the sign-in of this user is verified. */
async function check(userId: string): Promise<{ userId: string; aal: Aal }> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  return { userId, aal: error || !data ? { current: null, next: null } : { current: data.currentLevel, next: data.nextLevel } }
}

/**
 * How strongly this sign-in is verified. aal2 means a code from an authenticator app has been entered.
 * `aal` is null while checking; call `refresh` after enrolling or verifying a code.
 */
export function useAal(session: Session | null) {
  // Kept with whose sign-in it describes, so a different user never sees someone else's level.
  const [result, setResult] = useState<{ userId: string; aal: Aal } | null>(null)
  const userId = session?.user.id ?? null

  /** Check again, after enrolling or entering a code. */
  const refresh = useCallback(async () => {
    if (userId) setResult(await check(userId))
  }, [userId])

  useEffect(() => {
    if (!userId) return
    let active = true
    // An answer that arrives after a sign-out or another sign-in is dropped.
    void check(userId).then((next) => active && setResult(next))
    return () => {
      active = false
    }
  }, [userId])

  const aal = userId && result?.userId === userId ? result.aal : null
  return { aal, refresh }
}
