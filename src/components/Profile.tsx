import { useState } from 'react'
import { lastSeenLabel } from '../lib/leads'
import { useNameOf } from '../lib/team'
import { Avatar } from './Avatar'
import { PageHeader } from './PageHeader'

interface Props {
  email: string
  /** Save the name you go by. Returns an error to show, or null. */
  onName: (name: string) => Promise<string | null>
  others: { email: string; lastSeen: string }[]
  urls: Record<string, string>
  onUpload: (file: File) => Promise<string | null>
  onRemove: () => Promise<string | null>
}

/** Your picture, and the people you work with. */
export function Profile({ email, onName, others, urls, onUpload, onRemove }: Props) {
  const nameOf = useNameOf()
  const name = nameOf(email)
  // What is being typed. Kept apart from the saved name, so names arriving from the server mid-typing don't wipe it.
  const [draft, setDraft] = useState<string | null>(null)
  const [nameState, setNameState] = useState<{ saving: boolean; saved: boolean; error: string | null }>({ saving: false, saved: false, error: null })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = urls[email.toLowerCase()]

  async function saveName(value: string) {
    if (value.trim() === name) return setDraft(null)
    setNameState({ saving: true, saved: false, error: null })
    const error = await onName(value)
    setNameState({ saving: false, saved: !error, error })
    if (!error) setDraft(null)
  }

  async function run(action: () => Promise<string | null>) {
    setBusy(true)
    setError(null)
    setError(await action())
    setBusy(false)
  }

  return (
    <div className="max-w-[640px]">
      <PageHeader title="Profile" />

      <section className="flex flex-wrap items-center gap-6 border-t border-line py-6">
        <Avatar email={email} url={url} className="size-24 text-display" />
        <div className="min-w-0">
          <div className="text-lead font-semibold">{name}</div>
          <div className="break-all text-small text-muted">{email}</div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-small">
            <label className={`btn focus-within:outline-2 focus-within:outline-accent ${busy ? 'pointer-events-none opacity-50' : ''}`}>
              {busy ? 'Saving…' : url ? 'Change photo' : 'Upload photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = '' // so the same file can be picked again
                  if (file) void run(() => onUpload(file))
                }}
              />
            </label>
            {url && <button className="cursor-pointer px-2 py-1 text-muted hover:text-fg" disabled={busy} onClick={() => void run(onRemove)}>Remove</button>}
          </div>
          {error && <p role="alert" className="mb-0 mt-2 text-small text-danger">{error}</p>}
        </div>
      </section>

      <section className="border-t border-line py-6">
        <label htmlFor="your-name" className="block text-body font-semibold">Your name</label>
        <p id="your-name-hint" className="m-0 mb-3 text-small text-muted">How you show to the team: in the history, on the Activity page and in requests.</p>
        <div className="flex flex-wrap items-center gap-3">
          <input
            id="your-name"
            className="field w-64 max-w-full"
            value={draft ?? name}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={40}
            autoComplete="given-name"
            aria-describedby="your-name-hint"
            disabled={nameState.saving}
            onBlur={(e) => void saveName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <span role="status" className="text-small text-muted">{nameState.saving ? 'Saving…' : nameState.saved ? 'Saved' : ''}</span>
        </div>
        {nameState.error && <p role="alert" className="mb-0 mt-2 text-small text-danger">{nameState.error}</p>}
      </section>

      {others.length > 0 && (
        <section className="border-t border-line py-6">
          <h2 className="m-0 mb-3 text-body font-semibold">Team</h2>
          <ul className="m-0 grid list-none gap-3 p-0">
            {others.map((o) => (
              <li key={o.email} className="flex items-center gap-3 text-small">
                <Avatar email={o.email} url={urls[o.email.toLowerCase()]} className="size-10 text-body" />
                <span className="min-w-0">
                  <span className="block truncate" title={o.email}>{nameOf(o.email)}</span>
                  <span className="block text-caption text-muted">{lastSeenLabel(o.lastSeen)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
