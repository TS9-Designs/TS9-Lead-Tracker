import { useContext, useState } from 'react'
import { describe, undoPatch } from '../lib/history'
import { useHistory } from '../lib/historyContext'
import type { Lead } from '../lib/leads'
import { NamesContext } from '../lib/team'

const SHOWN = 5
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** Who changed what on this lead, newest first, with Undo on changes nothing has touched since. */
export function LeadHistory({ lead }: { lead: Lead }) {
  const { history, undo } = useHistory()
  const names = useContext(NamesContext)
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const mine = history.filter((e) => e.leadId === lead.id).sort((a, b) => b.changedAt.localeCompare(a.changedAt))
  if (!mine.length) return <p className="m-0 text-small text-muted">Changes to this lead will show here.</p>

  return (
    <>
      <ul className="m-0 grid list-none gap-0 p-0">
        {(all ? mine : mine.slice(0, SHOWN)).map((e) => {
          const text = describe(e, names)
          const undoable = undoPatch(e, lead) !== null
          return (
            <li key={e.id} className="flex items-start justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
              <div className="min-w-0">
                <div id={`change-${e.id}`} className="text-small">{text}</div>
                <div className="text-caption text-muted">{when(e.changedAt)}</div>
              </div>
              {undoable && (
                <button
                  className="shrink-0 cursor-pointer rounded-button border border-line-strong px-2.5 py-0.5 text-caption font-medium text-fg hover:border-accent disabled:cursor-wait disabled:opacity-50"
                  aria-describedby={`change-${e.id}`}
                  disabled={busy !== null}
                  onClick={async () => {
                    setBusy(e.id)
                    await undo(e)
                    setBusy(null)
                  }}
                >
                  Undo
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {mine.length > SHOWN && (
        <button className="mt-2 cursor-pointer text-small font-medium text-muted hover:text-fg" onClick={() => setAll((v) => !v)}>
          {all ? 'Show fewer' : `Show all ${mine.length}`}
        </button>
      )}
    </>
  )
}
