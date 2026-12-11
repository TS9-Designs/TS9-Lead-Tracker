import { useState } from 'react'
import { lastSeenLabel } from '../lib/leads'
import { firstName } from '../lib/requests'
import { Avatar } from './Avatar'
import { PageHeader } from './PageHeader'

interface Props {
  email: string
  others: { email: string; lastSeen: string }[]
  urls: Record<string, string>
  onUpload: (file: File) => Promise<string | null>
  onRemove: () => Promise<string | null>
}

/** Your picture, and the people you work with. */
export function Profile({ email, others, urls, onUpload, onRemove }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = urls[email.toLowerCase()]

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
          <div className="text-lead font-semibold">{firstName(email)}</div>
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

      {others.length > 0 && (
        <section className="border-t border-line py-6">
          <h2 className="m-0 mb-3 text-body font-semibold">Team</h2>
          <ul className="m-0 grid list-none gap-3 p-0">
            {others.map((o) => (
              <li key={o.email} className="flex items-center gap-3 text-small">
                <Avatar email={o.email} url={urls[o.email.toLowerCase()]} className="size-10 text-body" />
                <span className="min-w-0">
                  <span className="block truncate" title={o.email}>{firstName(o.email)}</span>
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
