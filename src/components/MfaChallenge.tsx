import { useState, type FormEvent } from 'react'
import { friendlyAuthError } from '../lib/password'
import { supabase } from '../lib/supabase'

/** Second step of signing in: the 6-digit code from the person's authenticator app. */
export function MfaChallenge({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('')
  const [state, setState] = useState<'idle' | 'checking'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setState('checking')
    setError(null)
    const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
    const factor = factors?.totp[0]
    if (listError || !factor) {
      setError(listError ? friendlyAuthError(listError.message) : 'No authenticator is set up for this account.')
      setState('idle')
      return
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() })
    if (error) {
      setError(error.message === 'Invalid TOTP code entered' ? 'That code is wrong or has expired. Try the newest one.' : friendlyAuthError(error.message))
      setState('idle')
      setCode('')
    } else onDone()
  }

  return (
    <div className="mx-auto mt-24 max-w-sm px-4">
      <h1 className="text-title font-semibold tracking-tight">Enter your code</h1>
      <p className="mt-1 text-muted">Open your authenticator app and type the 6-digit code for TS9 Lead Tracker.</p>
      <form onSubmit={submit} className="mt-6 grid gap-3">
        <input
          className="field"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        />
        <button className="btn btn-primary btn-lg" disabled={state === 'checking' || code.length !== 6}>
          {state === 'checking' ? 'Checking…' : 'Continue'}
        </button>
        {error && <p className="text-danger">{error}</p>}
        <button type="button" className="cursor-pointer text-left text-muted hover:text-fg" onClick={() => supabase.auth.signOut()}>
          Sign out
        </button>
      </form>
    </div>
  )
}
