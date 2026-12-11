import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { friendlyAuthError, passwordProblem } from '../lib/password'

/** Shown after someone opens a password-reset link: they choose a new password, then carry on into the tracker. */
export function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [state, setState] = useState<'idle' | 'saving'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const problem = passwordProblem(password, confirm)
    if (problem) {
      setError(problem)
      return
    }
    setState('saving')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setError(friendlyAuthError(error.message))
      setState('idle')
    } else onDone()
  }

  return (
    <div className="mx-auto mt-24 max-w-sm px-4">
      <h1 className="text-title font-semibold tracking-tight">Choose a new password</h1>
      <p className="mt-1 text-muted">Pick a password you have not used here before: at least 10 characters, with upper case, lower case and a number.</p>
      <form onSubmit={submit} className="mt-6 grid gap-3">
        <input
          className="field"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          placeholder="New password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <input
          className="field"
          type="password"
          required
          autoComplete="new-password"
          placeholder="Type it again"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        <button className="btn btn-primary btn-lg" disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Save password'}</button>
        {error && <p className="text-danger">{error}</p>}
      </form>
    </div>
  )
}
