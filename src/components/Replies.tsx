import { useState } from 'react'
import type { Lead, ProgressEntry } from '../lib/leads'
import { candidatesOf, replyNote, waiting, type SmsReply } from '../lib/replies'
import { daysSince } from '../lib/requests'
import { ErrorBanner } from './ErrorBanner'
import { PageHeader } from './PageHeader'

interface Props {
  replies: SmsReply[]
  leads: Lead[]
  updates: ProgressEntry[]
  onOpen: (leadId: string) => void
  onHandle: (id: string, done: boolean) => Promise<boolean>
  onLink: (id: string, leadId: string) => Promise<boolean>
  onAddUpdate: (leadId: string, body: string) => Promise<boolean>
  error: string | null
  onDismissError: () => void
}

const when = (iso: string) => {
  const d = daysSince(iso)
  const time = new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return d === 0 ? `Today, ${time}` : d === 1 ? `Yesterday, ${time}` : `${new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`
}

/** Texts people sent back, newest problems first: who they are, what they said, and what is left to do about it. */
export function Replies({ replies, leads, updates, onOpen, onHandle, onLink, onAddUpdate, error, onDismissError }: Props) {
  const [showDone, setShowDone] = useState(false)
  const open = waiting(replies)
  const done = replies.filter((r) => r.handledAt).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, 30)
  const byId = new Map(leads.map((l) => [l.id, l]))

  const place = async (r: SmsReply, leadId: string) => {
    if (!(await onLink(r.id, leadId))) return
    await onAddUpdate(leadId, replyNote(r))
  }

  const row = (r: SmsReply) => {
    const lead = r.leadId ? byId.get(r.leadId) : undefined
    const last = lead ? updates.filter((u) => u.leadId === lead.id && !u.body.startsWith('Replied by text')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] : undefined
    const choices = candidatesOf(r, leads)
    return (
      <li key={r.id} className="border-b border-line px-4 py-3 text-small last:border-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div>
              {lead ? (
                <button className="cursor-pointer font-semibold hover:text-accent" onClick={() => onOpen(lead.id)}>{lead.name || '(no name)'}</button>
              ) : (
                <b className="font-semibold">{r.contactName || 'Unknown number'}</b>
              )}
              <span className="text-muted"> · {when(r.receivedAt)}{lead ? ` · ${lead.stage}` : ''}</span>
              {r.isStop && <span className="ml-2 rounded-full border border-line-strong px-2 py-0.5 text-caption text-muted">Opted out</span>}
            </div>
            <p className="m-0 mt-1 whitespace-pre-wrap text-body">{r.body}</p>
            {last && <p className="m-0 mt-1 text-caption text-muted">Last note: {last.body}</p>}
            {!lead && r.match === 'ambiguous' && <p className="m-0 mt-1 text-caption text-muted">More than one lead has this name. Pick the right one:</p>}
            {!lead && r.match === 'none' && <p className="m-0 mt-1 text-caption text-muted">No lead has this name. Open the lead and add a note, or ignore it if it isn’t a lead.</p>}
            {!lead && choices.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {choices.map((c) => (
                  <button key={c.id} className="btn" onClick={() => void place(r, c.id)}>
                    {c.name} · {c.stage}{c.location ? ` · ${c.location}` : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            {lead && !r.handledAt && <button className="btn" onClick={() => onOpen(lead.id)}>Open lead</button>}
            <button className="btn" onClick={() => void onHandle(r.id, !r.handledAt)}>{r.handledAt ? 'Reopen' : 'Done'}</button>
          </div>
        </div>
      </li>
    )
  }

  return (
    <>
      <PageHeader title="Replies" />
      {error && <ErrorBanner message={error} onDismiss={onDismissError} className="mb-4" />}
      <section aria-labelledby="replies-waiting">
        <h2 id="replies-waiting" className="mb-2 text-body font-semibold">Waiting <span className="font-normal text-muted">{open.length}</span></h2>
        <div className="rounded-card border border-line bg-surface">
          {open.length === 0 ? <div className="px-4 py-3 text-small text-muted">No replies waiting.</div> : <ul className="m-0 list-none p-0">{open.map(row)}</ul>}
        </div>
      </section>
      {done.length > 0 && (
        <section className="mt-8" aria-labelledby="replies-done">
          <h2 id="replies-done" className="mb-2 text-body font-semibold">
            <button className="cursor-pointer font-semibold" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)}>
              Done <span className="font-normal text-muted">{done.length}</span>
            </button>
          </h2>
          {showDone && <div className="rounded-card border border-line bg-surface"><ul className="m-0 list-none p-0">{done.map(row)}</ul></div>}
        </section>
      )}
    </>
  )
}
