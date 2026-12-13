import { useContext, useState } from 'react'
import { person, recentlyDeleted } from '../lib/history'
import { useHistory } from '../lib/historyContext'
import type { Lead } from '../lib/leads'
import { NamesContext } from '../lib/team'

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Leads deleted in the last 30 days, each with a button to bring it back. */
export function RecentlyDeleted({ leads }: { leads: Lead[] }) {
  const { history, restore } = useHistory()
  const names = useContext(NamesContext)
  const [busy, setBusy] = useState<string | null>(null)
  const gone = recentlyDeleted(history, leads)
  if (!gone.length) return null

  return (
    <section aria-labelledby="deleted-title" className="mt-10">
      <h2 id="deleted-title" className="m-0 mb-1 text-heading font-semibold">Recently deleted</h2>
      <p className="m-0 mb-3 text-small text-muted">Bring a lead back as it was, with its progress notes and requests, for 30 days after it was deleted.</p>
      <ul className="m-0 list-none border-t border-line p-0">
        {gone.map((d) => (
          <li key={d.entry.id} className="flex items-center justify-between gap-3 border-b border-line py-3">
            <div className="min-w-0">
              <div className="truncate font-semibold">{d.lead.name || '(no name)'}</div>
              <div className="text-caption text-muted">
                {[d.lead.stage, d.entry.changedBy && `deleted by ${person(d.entry.changedBy, names)}`, when(d.entry.changedAt)].filter(Boolean).join(' · ')}
              </div>
            </div>
            <button
              className="btn shrink-0"
              aria-label={`Bring back ${d.lead.name || 'this lead'}`}
              disabled={busy !== null}
              onClick={async () => {
                setBusy(d.entry.id)
                await restore(d)
                setBusy(null)
              }}
            >
              Bring back
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
