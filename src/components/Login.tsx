import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export function Login() {
  const [mode, setMode] = useState<'password' | 'link'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setState('sending')
    setError(null)
    if (mode === 'password') {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) {
        setError(error.message === 'Invalid login credentials' ? 'Wrong email or password. If you have not set a password yet, use the email link below.' : error.message)
        setState('idle')
      }
      return
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
    if (error) {
      setError(error.message)
      setState('idle')
    } else setState('sent')
  }

  const switchMode = () => {
    setMode(mode === 'password' ? 'link' : 'password')
    setError(null)
    setState('idle')
  }

  return (
    <div className="mx-auto mt-24 max-w-sm px-4">
      <h1 className="text-[22px] font-semibold tracking-tight">TS9 Lead Tracker</h1>
      <p className="mt-1 text-muted">
        {mode === 'password'
          ? 'Sign in with the email address you were invited with and your password.'
          : 'Sign in with the email address you were invited with. We will send a one-time link.'}
      </p>
      {state === 'sent' ? (
        <p className="mt-6 rounded-card border border-line bg-surface p-4">
          Check your inbox for the sign-in link. Once you are in, use Password at the top to set one, so you do not need a link next time.
        </p>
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
          {mode === 'password' && (
            <input
              className="field"
              type="password"
              required
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          <button className="btn btn-primary" disabled={state === 'sending'}>
            {state === 'sending' ? 'Working…' : mode === 'password' ? 'Sign in' : 'Email me a link'}
          </button>
          {error && <p className="text-danger">{error}</p>}
          <button type="button" className="cursor-pointer text-left text-muted hover:text-fg" onClick={switchMode}>
            {mode === 'password' ? 'First time or forgot your password? Email me a link' : 'Use my password instead'}
          </button>
        </form>
      )}
    </div>
  )
}
