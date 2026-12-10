import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { friendlyAuthError, passwordProblem } from '../lib/password'
import { Logo } from './Logo'

type Mode = 'password' | 'link' | 'signup' | 'reset'

const INTRO: Record<Mode, string> = {
  password: 'Sign in with your email address and password.',
  link: 'Sign in with your email address. We will send a one-time link.',
  reset: 'Enter your email address and we will send you a link to choose a new password.',
  signup: 'Create an account with your work email. You can see the leads once the team has approved your email.',
}

export function Login() {
  const [mode, setMode] = useState<Mode>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setState('sending')
    setError(null)
    const address = email.trim()
    if (mode === 'password') {
      const { error } = await supabase.auth.signInWithPassword({ email: address, password })
      if (error) {
        setError(friendlyAuthError(error.message))
        setState('idle')
      }
      return
    }
    if (mode === 'signup') {
      const problem = passwordProblem(password, confirm)
      if (problem) {
        setError(problem)
        setState('idle')
        return
      }
      const { data, error } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: window.location.origin } })
      if (error) {
        setError(friendlyAuthError(error.message))
        setState('idle')
      } else if (data.user && data.user.identities?.length === 0) {
        // Supabase answers "success" for an address that already has an account; tell the person instead of leaving them waiting.
        setError('That email already has an account. Sign in, or use "Forgot your password?" to choose a new one.')
        setState('idle')
      } else setState('sent')
      return
    }
    if (mode === 'reset') {
      const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: window.location.origin })
      if (error) {
        setError(friendlyAuthError(error.message))
        setState('idle')
      } else setState('sent')
      return
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
    if (error) {
      setError(error.message)
      setState('idle')
    } else setState('sent')
  }

  const go = (m: Mode) => {
    setMode(m)
    setPassword('')
    setConfirm('')
    setError(null)
    setState('idle')
  }

  const needsPassword = mode === 'password' || mode === 'signup'
  const button =
    state === 'sending'
      ? 'Working…'
      : mode === 'password'
        ? 'Sign in'
        : mode === 'signup'
          ? 'Create account'
          : mode === 'reset'
            ? 'Send reset link'
            : 'Email me a link'

  return (
    <div className="mx-auto max-w-[860px] px-4 pb-16 pt-16 text-center sm:pt-24">
      <Logo className="mx-auto mb-6 h-12 w-14 text-fg" />
      <h1 className="hero-title">ts9 <em>Lead Tracker</em></h1>
      <p className="hero-lead">{INTRO[mode]}</p>
      <div className="mx-auto max-w-sm text-left">
      {state === 'sent' ? (
        <p className="mt-8 rounded-card border border-line bg-surface p-4">
          {mode === 'signup'
            ? 'Check your inbox and confirm your email, then sign in. If your email is on the approved list you will see the leads straight away.'
            : mode === 'reset'
              ? 'If that email has an account, a link to choose a new password is on its way. Check your inbox.'
              : 'Check your inbox for the sign-in link. Once you are in, use Change password at the top if you want to set one.'}
        </p>
      ) : (
        <form onSubmit={submit} className="mt-8 grid gap-3">
          <input
            className="field"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {needsPassword && (
            <input
              className="field"
              type="password"
              required
              minLength={mode === 'signup' ? 10 : undefined}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              placeholder={mode === 'signup' ? 'Choose a password (10+ characters)' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          {mode === 'signup' && (
            <>
              <input
                className="field"
                type="password"
                required
                autoComplete="new-password"
                placeholder="Type the password again"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
              <p className="text-[13px] text-muted">At least 10 characters, with upper case, lower case and a number.</p>
            </>
          )}
          <button className="btn btn-primary" disabled={state === 'sending'}>{button}</button>
          {error && <p className="text-danger">{error}</p>}
          <div className="mt-2 grid justify-items-center gap-2 text-[13px] text-muted">
            {mode !== 'password' && (
              <button type="button" className="hero-link" onClick={() => go('password')}>
                Sign in with my password
              </button>
            )}
            {mode !== 'signup' && (
              <button type="button" className="hero-link" onClick={() => go('signup')}>
                New here? Create an account
              </button>
            )}
            {mode !== 'reset' && (
              <button type="button" className="hero-link" onClick={() => go('reset')}>
                Forgot your password?
              </button>
            )}
            {mode !== 'link' && (
              <button type="button" className="hero-link" onClick={() => go('link')}>
                Email me a sign-in link instead
              </button>
            )}
          </div>
        </form>
      )}
      </div>
    </div>
  )
}
