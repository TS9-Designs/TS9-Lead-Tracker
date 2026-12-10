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

  const input =
    'w-full rounded-none border-0 border-b border-line-strong bg-transparent px-0 pb-3 pt-2 text-base outline-none focus:border-fg'
  const label = 'grid gap-0 text-xs text-muted'

  return (
    <div className="min-h-svh md:grid md:grid-cols-[1.15fr_1fr]">
      <img
        src="/team.webp"
        alt="The ts9designs team reviewing drawings together"
        className="h-56 w-full object-cover object-[70%_42%] md:sticky md:top-0 md:h-svh md:object-[68%_50%]"
      />
      <div className="flex flex-col justify-center px-6 py-10 sm:px-12 md:py-14 lg:px-20">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="h-10 w-11 text-fg" />
          <h1 className="mt-6 text-[clamp(1.75rem,3.2vw,2.5rem)] font-light leading-[1.15] tracking-[-0.02em]">
            <span className="block font-semibold">ts9designs</span> Lead Tracker
          </h1>
          {state !== 'sent' &&
            (mode === 'password' ? (
              <p className="mt-4 text-lg font-light leading-relaxed">
                <span className="font-semibold">Your leads,</span> calls and ads in one place.
              </p>
            ) : (
              <p className="mt-3 text-muted">{INTRO[mode]}</p>
            ))}
          {state === 'sent' ? (
            <p className="mt-8 border-t border-line pt-5">
              {mode === 'signup'
                ? 'Check your inbox and confirm your email, then sign in. If your email is on the approved list you will see the leads straight away.'
                : mode === 'reset'
                  ? 'If that email has an account, a link to choose a new password is on its way. Check your inbox.'
                  : 'Check your inbox for the sign-in link. Once you are in, use Change password at the top if you want to set one.'}
            </p>
          ) : (
            <form onSubmit={submit} className="mt-8 grid gap-6">
              <label className={label}>
                Email
                <input
                  className={`${input} text-fg`}
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@ts9designs.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {needsPassword && (
                <label className={label}>
                  Password
                  <input
                    className={`${input} text-fg`}
                    type="password"
                    required
                    minLength={mode === 'signup' ? 10 : undefined}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    placeholder={mode === 'signup' ? 'Choose a password (10+ characters)' : 'Your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
              )}
              {mode === 'signup' && (
                <>
                  <label className={label}>
                    Password again
                    <input
                      className={`${input} text-fg`}
                      type="password"
                      required
                      autoComplete="new-password"
                      placeholder="Type the password again"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                    />
                  </label>
                  <p className="text-[13px] text-muted">At least 10 characters, with upper case, lower case and a number.</p>
                </>
              )}
              <button className="btn btn-primary mt-2 rounded-full" disabled={state === 'sending'}>{button}</button>
              {error && <p className="text-danger" role="alert">{error}</p>}
            </form>
          )}
          <div className="mt-5 flex flex-wrap justify-between gap-x-4 gap-y-2 text-[13px]">
            {mode !== 'password' && (
              <button type="button" className="hero-link" onClick={() => go('password')}>
                Sign in with my password
              </button>
            )}
            {state !== 'sent' && mode !== 'reset' && (
              <button type="button" className="hero-link" onClick={() => go('reset')}>
                Forgot your password?
              </button>
            )}
            {state !== 'sent' && mode !== 'link' && (
              <button type="button" className="hero-link" onClick={() => go('link')}>
                Email me a sign-in link
              </button>
            )}
          </div>
          {state !== 'sent' && mode !== 'signup' && (
            <p className="mt-8 border-t border-line pt-5 text-[13px] text-muted">
              New to the team?{' '}
              <button type="button" className="hero-link" onClick={() => go('signup')}>
                Create an account
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
