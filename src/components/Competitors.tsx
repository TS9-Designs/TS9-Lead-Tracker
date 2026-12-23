import { useState } from 'react'
import { checkLine, FIELDS, recentChange, type Competitor, type CompetitorChange, type Facts } from '../lib/competitors'
import { ErrorBanner } from './ErrorBanner'
import { PageHeader } from './PageHeader'

interface Props {
  competitors: Competitor[]
  changes: CompetitorChange[]
  loaded: boolean
  onSave: (c: Competitor, next: Facts) => Promise<boolean>
  error: string | null
  onDismissError: () => void
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const factsOf = (c: Competitor): Facts => Object.fromEntries(FIELDS.map(({ key }) => [key, c[key]])) as Facts
const quiet = (v: string) => /^(not published|unknown|varies|after quote form|custom quote)/i.test(v.trim())

/** What rivals publish about price, speed and coverage, next to TS9's own row. Facts are edited here; a weekly check flags rival pages that changed. */
export function Competitors({ competitors, changes, loaded, onSave, error, onDismissError }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Facts | null>(null)
  const [saving, setSaving] = useState(false)

  const checked = competitors.map((c) => c.checkedAt).filter((d): d is string => !!d).sort().pop()
  const start = (c: Competitor) => {
    setEditing(c.id)
    setDraft(factsOf(c))
  }
  const stop = () => {
    setEditing(null)
    setDraft(null)
  }
  const save = async (c: Competitor) => {
    if (!draft) return
    setSaving(true)
    if (await onSave(c, draft)) stop()
    setSaving(false)
  }

  return (
    <>
      <PageHeader title="Competitors">
        <span className="text-small text-muted">{checked ? `Sites checked ${day(checked)} · checked again every Monday` : 'Sites are checked every Monday'}</span>
      </PageHeader>
      {error && <ErrorBanner message={error} onDismiss={onDismissError} className="mb-4" />}

      {loaded && !competitors.length ? (
        <p className="m-0 max-w-prose text-body text-muted">
          No competitors yet. Run <code>supabase/migrations/031_competitors.sql</code> in the Supabase SQL editor to add the five and our own row.
        </p>
      ) : (
        <>
          <p className="m-0 mb-4 max-w-prose text-body text-muted">What five rivals publish about price, speed and coverage, next to ours. When a rival's site changes, its row says so; check the site and edit the facts.</p>
          <div className="overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full min-w-[60rem] text-left text-small">
              <thead className="text-caption text-muted">
                <tr>
                  <th scope="col" className="w-[19%] px-4 py-2 font-normal">Business</th>
                  {FIELDS.map((f) => (
                    <th key={f.key} scope="col" className="px-4 py-2 font-normal">{f.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {competitors.map((c) => {
                  const open = editing === c.id && draft
                  return (
                    <tr key={c.id} className="border-t border-line align-top">
                      <th scope="row" className={`px-4 py-3 ${c.ours ? 'font-semibold' : 'font-medium'}`}>
                        <div className="flex items-baseline justify-between gap-3">
                          <span>{c.name}</span>
                          {!open && (
                            <button
                              className="cursor-pointer border-0 bg-transparent p-0 text-caption font-normal text-muted underline hover:text-fg"
                              onClick={() => start(c)}
                              aria-label={`Edit ${c.name}`}
                            >
                              Edit
                            </button>
                          )}
                        </div>
                        <a className="font-normal text-muted" href={`https://${c.domain}`} target="_blank" rel="noopener noreferrer">{c.domain}</a>
                        <div className={`mt-1 text-caption font-normal ${c.pageStatus === 'changed' ? 'text-fg' : 'text-muted'}`}>{checkLine(c, day)}</div>
                        {open && (
                          <div className="mt-2 flex gap-2 font-normal">
                            <button className="btn btn-primary" disabled={saving} onClick={() => void save(c)}>{saving ? 'Saving…' : 'Save'}</button>
                            <button className="btn" disabled={saving} onClick={stop}>Cancel</button>
                          </div>
                        )}
                      </th>
                      {FIELDS.map(({ key, label }) => {
                        const ch = recentChange(changes, c.id, key)
                        return (
                          <td key={key} className={`px-4 py-3 ${c.ours ? 'font-semibold' : ''} ${quiet(c[key]) ? 'text-muted' : ''}`}>
                            {open ? (
                              <textarea
                                rows={3}
                                className="field w-full resize-y font-normal"
                                aria-label={`${label}, ${c.name}`}
                                value={draft[key]}
                                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                              />
                            ) : (
                              c[key] || <span className="text-muted">Not known</span>
                            )}
                            {ch && !open && (
                              <div className="mt-1 text-caption font-normal text-muted">
                                Changed {day(ch.changedAt)} · was {ch.oldValue || 'blank'}
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="mb-0 mt-3 max-w-prose text-caption text-muted">
            Facts come from each business's public pages. An edit shows the old value under the new one for a week. Prices are starting prices as each site states them.
          </p>
        </>
      )}
    </>
  )
}
