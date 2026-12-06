import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export function Login() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setState('sending')
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
    if (error) {
      setError(error.message)
      setState('idle')
    } else setState('sent')
  }

  return (
    <div className="mx-auto mt-24 max-w-sm px-4">
      <h1 className="text-[22px] font-semibold tracking-tight">TS9 Lead Tracker</h1>
      <p className="mt-1 text-muted">Sign in with the email address you were invited with. We will send a one-time link.</p>
      {state === 'sent' ? (
        <p className="mt-6 rounded-card border border-line bg-surface p-4">Check your inbox for the sign-in link.</p>
      ) : (
        <form onSubmit={submit} className="mt-6 grid gap-3">
          <input
            className="field"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className="btn btn-primary" disabled={state === 'sending'}>
            {state === 'sending' ? 'Sending…' : 'Email me a link'}
          </button>
          {error && <p className="text-danger">{error}</p>}
        </form>
      )}
    </div>
  )
}
