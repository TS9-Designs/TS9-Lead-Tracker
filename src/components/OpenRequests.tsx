import { daysSince, openRequests } from '../lib/requests'
import { useNameOf } from '../lib/team'
import { useRequests } from '../lib/requestsContext'
import type { Lead } from '../lib/leads'

/** Every request still waiting on someone, in both directions. */
export function OpenRequests({ leads, onOpen }: { leads: Lead[]; onOpen: (leadId: string) => void }) {
  const nameOf = useNameOf()
  const { requests, resolve } = useRequests()
  const open = openRequests(requests).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const name = (id: string) => leads.find((l) => l.id === id)?.name || '(no name)'
  return (
    <section className="mt-6 min-w-0" aria-labelledby="open-requests-title">
      <h2 id="open-requests-title" className="mb-2 text-body font-semibold">Open requests <span className="font-normal text-muted">{open.length}</span></h2>
      <div className="rounded-card border border-line bg-surface">
        {open.length === 0 ? (
          <div className="px-4 py-3 text-small text-muted">Nothing is waiting. To ask a question, open a lead.</div>
        ) : (
          <ul>
            {open.map((r) => {
              const d = daysSince(r.createdAt)
              return (
                <li key={r.id} className="flex items-start justify-between gap-3 border-b border-line px-4 py-3 text-small last:border-0">
                  <button className="min-w-0 cursor-pointer text-left" onClick={() => onOpen(r.leadId)}>
                    <b className="font-medium hover:text-accent">{name(r.leadId)}</b>
                    <span className="text-muted"> · {nameOf(r.from)} to {nameOf(r.to)} · {d === 0 ? 'today' : d === 1 ? '1 day' : `${d} days`}</span>
                    <br /><span className="text-muted">{r.body}</span>
                  </button>
                  <button className="btn shrink-0" onClick={() => resolve(r.id, true)}>Mark done</button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
