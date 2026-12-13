import { useContext, useState } from 'react'
import { PEOPLE, daysSince } from '../lib/requests'
import { MembersContext, useNameOf } from '../lib/team'
import { useRequests } from '../lib/requestsContext'

const ago = (iso: string) => {
  const d = daysSince(iso)
  return d === 0 ? 'today' : d === 1 ? '1 day ago' : `${d} days ago`
}

/** Questions between Martin and Nadif about one lead. Replaces the back and forth in chat. */
export function LeadRequests({ leadId }: { leadId: string }) {
  const nameOf = useNameOf()
  const { requests, me, ask, resolve } = useRequests()
  const members = useContext(MembersContext)
  // Everyone on the team list, others first; the two people the tracker has always known until the list loads.
  const people = members.length ? members.map((m) => m.email) : PEOPLE
  const self = me?.toLowerCase()
  const order = [...people.filter((p) => p !== self), ...people.filter((p) => p === self)]
  const [picked, setPicked] = useState<string | null>(null)
  const to = picked && order.includes(picked) ? picked : order[0]
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const mine = requests
    .filter((r) => r.leadId === leadId)
    .sort((a, b) => Number(!!a.doneAt) - Number(!!b.doneAt) || b.createdAt.localeCompare(a.createdAt))
  async function send() {
    if (!text.trim() || busy) return
    setBusy(true)
    await ask(leadId, to, text)
    setText('')
    setBusy(false)
  }
  return (
    <div>
      <div className="text-caption text-muted">Ask the other person something about this lead. It shows at the top of their screen until they mark it done.</div>
      <div className="mt-1.5 flex flex-wrap gap-2">
        <select className="field w-auto" aria-label="Ask who" value={to} onChange={(e) => setPicked(e.target.value)}>
          {order.map((p) => <option key={p} value={p}>Ask {nameOf(p)}</option>)}
        </select>
        <input
          className="field min-w-0 flex-1 basis-60"
          aria-label="Your request"
          placeholder="e.g. How much did they pay?"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void send() }}
        />
        <button className="btn btn-primary" disabled={busy || !text.trim()} onClick={send}>Send request</button>
      </div>
      {mine.length > 0 && (
        <ul className="mt-2 grid gap-1.5">
          {mine.map((r) => (
            <li key={r.id} className={`flex items-start justify-between gap-3 text-small ${r.doneAt ? 'text-muted' : ''}`}>
              <span className="min-w-0">
                <b className="font-medium">{nameOf(r.from)} to {nameOf(r.to)}</b> · {ago(r.createdAt)}<br />
                <span className={r.doneAt ? 'line-through' : 'text-muted'}>{r.body}</span>
              </span>
              <button className="btn shrink-0" onClick={() => resolve(r.id, !r.doneAt)}>{r.doneAt ? 'Reopen' : 'Mark done'}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
