import { useEffect, useState, type FormEvent } from 'react'
import { friendlyAuthError } from '../lib/password'
import { supabase } from '../lib/supabase'

interface Pending {
  factorId: string
  qr: string
  secret: string
}

/** One-time setup of two-step sign-in: scan the QR code with an authenticator app, then confirm with a code. */
export function MfaEnroll({ onDone }: { onDone: () => void }) {
  const [pending, setPending] = useState<Pending | null>(null)
  const [code, setCode] = useState('')
  const [state, setState] = useState<'idle' | 'checking'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function start() {
      // Clear any half-finished setup from an earlier visit.
      const { data: existing } = await supabase.auth.mfa.listFactors()
      for (const f of existing?.all ?? []) if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator app' })
      if (!active) return
      if (error || !data) setError(error ? friendlyAuthError(error.message) : 'Could not start setup.')
      else setPending({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
    }
    void start()
    return () => {
      active = false
    }
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!pending) return
    setState('checking')
    setError(null)
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: pending.factorId, code: code.trim() })
    if (error) {
      setError(error.message === 'Invalid TOTP code entered' ? 'That code is wrong or has expired. Try the newest one.' : friendlyAuthError(error.message))
      setState('idle')
      setCode('')
    } else onDone()
  }

  return (
    <div className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="text-title font-semibold tracking-tight">Set up two-step sign-in</h1>
      <p className="mt-1 text-muted">
        The tracker holds client names, phones and emails, so everyone signs in with a code as well as a password. This takes a minute and is only needed once.
      </p>
      <ol className="mt-5 grid list-decimal gap-1 pl-5 text-muted">
        <li>Install an authenticator app (Google Authenticator, Microsoft Authenticator, Authy or 1Password).</li>
        <li>In the app, add an account and scan this code.</li>
        <li>Type the 6-digit code it shows below.</li>
      </ol>
      {pending ? (
        <>
          <div className="mt-5 grid justify-center rounded-card border border-line bg-white p-3">
            <img src={pending.qr} alt="QR code to scan with your authenticator app" width={180} height={180} />
          </div>
          <details className="mt-3 text-muted">
            <summary className="cursor-pointer">Cannot scan it? Type this key instead</summary>
            <code className="mt-2 block break-all rounded-card border border-line p-2 text-fg">{pending.secret}</code>
          </details>
          <form onSubmit={submit} className="mt-5 grid gap-3">
            <input
              className="field"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              placeholder="123456"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
            <button className="btn btn-primary btn-lg" disabled={state === 'checking' || code.length !== 6}>
              {state === 'checking' ? 'Checking…' : 'Turn on two-step sign-in'}
            </button>
            {error && <p className="text-danger">{error}</p>}
          </form>
        </>
      ) : (
        <p className="mt-5 text-muted">{error ?? 'Getting your code ready…'}</p>
      )}
      <button type="button" className="mt-4 cursor-pointer text-muted hover:text-fg" onClick={() => supabase.auth.signOut()}>
        Sign out
      </button>
    </div>
  )
}
