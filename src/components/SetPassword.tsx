import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { friendlyAuthError, passwordProblem } from '../lib/password'

/** Lets a signed-in person choose their own password, so they can sign in without an email link. */
export function SetPassword() {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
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
    } else {
      setState('saved')
      setPassword('')
      setConfirm('')
    }
  }

  const close = () => {
    setOpen(false)
    setState('idle')
    setError(null)
    setPassword('')
    setConfirm('')
  }

  if (!open)
    return (
      <button className="cursor-pointer px-1.5 py-1 text-muted hover:text-fg" onClick={() => setOpen(true)}>
        Change password
      </button>
    )

  return (
    <form onSubmit={submit} className="mt-3 flex w-full flex-wrap items-center gap-2 border-t border-line pt-3 text-[13px]">
      {state === 'saved' ? (
        <>
          <span>Password saved. You can sign in with it from now on.</span>
          <button type="button" className="cursor-pointer text-muted hover:text-fg" onClick={close}>Close</button>
        </>
      ) : (
        <>
          <label className="text-muted" htmlFor="new-password">New password</label>
          <input
            id="new-password"
            className="field max-w-[220px]"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            placeholder="10+ characters, upper, lower, number"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <input
            className="field max-w-[220px]"
            type="password"
            required
            autoComplete="new-password"
            aria-label="Type the new password again"
            placeholder="Type it again"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <button className="btn btn-primary" disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Save'}</button>
          <button type="button" className="cursor-pointer text-muted hover:text-fg" onClick={close}>Cancel</button>
          {error && <span className="text-danger">{error}</span>}
        </>
      )}
    </form>
  )
}
