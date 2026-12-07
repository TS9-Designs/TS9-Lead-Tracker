import { useEffect, useMemo, useState } from 'react'
import { Details, capturedLabel, shortDate } from './LeadTable'
import {
  STAGES,
  STAGE_HINTS,
  followUpOf,
  money,
  paidTotal,
  todayStr,
  type Lead,
  type ProgressEntry,
  type Stage,
} from '../lib/leads'

interface Props {
  leads: Lead[]
  updates: ProgressEntry[]
  onUpdate: (id: string, patch: Partial<Lead>) => void
  onRemove: (id: string) => void
  onAddUpdate: (leadId: string, body: string) => Promise<void>
  onRemoveUpdate: (id: string) => void
}

const stagePatch = (l: Lead, stage: Stage): Partial<Lead> =>
  stage === 'Call booked' && !l.callDate ? { stage, callDate: todayStr() } : { stage }

const newest = (a: Lead, b: Lead) => (b.capturedAt ?? `${b.leadDate}T00:00`).localeCompare(a.capturedAt ?? `${a.leadDate}T00:00`)

/** One column per stage; each lead is a card. Drag a card to another column, or use its stage menu. */
export function Board({ leads, updates, ...handlers }: Props) {
  const [bigOnly, setBigOnly] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [over, setOver] = useState<Stage | null>(null)

  const shown = useMemo(() => (bigOnly ? leads.filter((l) => l.band === 'big') : leads), [leads, bigOnly])
  const open = leads.find((l) => l.id === openId) ?? null

  useEffect(() => {
    if (!openId) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenId(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openId])

  return (
    <section className="mt-6 min-w-0" aria-label="Pipeline board">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">Pipeline ({shown.length})</h2>
          <div className="text-xs text-muted">Drag a card to a new column, or use the menu on the card. Click a name for details.</div>
        </div>
        <button
          aria-pressed={bigOnly}
          onClick={() => setBigOnly((v) => !v)}
          className="cursor-pointer rounded-card border border-line px-3.5 py-1.5 text-muted aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent"
        >
          Big projects only
        </button>
      </div>

      <div className="flex snap-x gap-0 overflow-x-auto rounded-card border border-line bg-surface">
        {STAGES.map((stage) => {
          const col = shown.filter((l) => l.stage === stage).sort(newest)
          return (
            <div
              key={stage}
              className={`min-w-[236px] flex-1 snap-start border-t-2 ${stage === 'Paid / started' ? 'border-t-gold' : 'border-t-transparent'} border-r border-line last:border-r-0 ${over === stage ? 'bg-accent-soft' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(stage) }}
              onDragLeave={() => setOver((s) => (s === stage ? null : s))}
              onDrop={(e) => {
                e.preventDefault()
                setOver(null)
                const lead = leads.find((l) => l.id === e.dataTransfer.getData('text/plain'))
                if (lead && lead.stage !== stage) handlers.onUpdate(lead.id, stagePatch(lead, stage))
              }}
            >
              <h3 className="flex items-center justify-between px-3 pb-2 pt-3 text-xs font-semibold" title={STAGE_HINTS[stage]}>
                {stage}
                <span className="rounded-[10px] border border-line-strong px-2 font-normal tabular-nums text-muted">{col.length}</span>
              </h3>
              <ul className="grid max-h-[70vh] min-h-24 content-start gap-2 overflow-y-auto px-2 pb-3">
                {col.length === 0 && <li className="px-1 text-xs text-muted">Nobody here.</li>}
                {col.map((l) => {
                  const flag = followUpOf(l, updates.filter((u) => u.leadId === l.id))
                  const paid = paidTotal(l)
                  const facts = [l.type, l.location, l.sizeText && `${l.sizeText} sq ft`].filter(Boolean).join(' · ')
                  return (
                    <li
                      key={l.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)}
                      className="rounded-xl border border-line bg-bg px-2.5 py-2 text-[13px]"
                    >
                      <button
                        className="flex w-full cursor-pointer items-center gap-2 text-left font-medium hover:text-accent"
                        onClick={() => setOpenId(l.id)}
                      >
                        <span
                          className={`size-[7px] shrink-0 rounded-full ${flag ? 'bg-danger' : 'bg-line-strong'}`}
                          role="img"
                          aria-label={flag ? 'Needs follow-up' : 'On track'}
                        />
                        <span className="truncate">{l.name || '(no name)'}</span>
                      </button>
                      {facts && <div className="mt-0.5 line-clamp-2 text-xs text-muted">{facts}</div>}
                      <div className="mt-0.5 text-xs text-muted">
                        {[l.callDate && `Call ${shortDate(l.callDate)}`, l.capturedAt ? capturedLabel(l.capturedAt) : shortDate(l.leadDate), paid > 0 && `${money(paid)} paid`].filter(Boolean).join(' · ')}
                      </div>
                      {flag && <div className="mt-1 text-xs text-danger">{flag.reason}</div>}
                      <select
                        className="cell mt-1.5 text-xs text-muted"
                        aria-label={`Stage for ${l.name}`}
                        value={l.stage}
                        onChange={(e) => handlers.onUpdate(l.id, stagePatch(l, e.target.value as Stage))}
                      >
                        {STAGES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-20 flex items-start justify-center overflow-y-auto bg-black/40 p-4"
          onClick={() => setOpenId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Details for ${open.name}`}
            className="my-8 w-full max-w-3xl overflow-hidden rounded-card border border-line bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 font-semibold"><span className="truncate">{open.name}</span> <span className="font-normal text-muted">· {open.stage}</span></div>
              <button className="cursor-pointer rounded-lg px-2 py-0.5 text-muted hover:text-fg" onClick={() => setOpenId(null)}>Close</button>
            </div>
            <Details
              l={open}
              entries={updates.filter((u) => u.leadId === open.id)}
              onUpdate={handlers.onUpdate}
              onRemove={(id) => { handlers.onRemove(id); setOpenId(null) }}
              onAddUpdate={handlers.onAddUpdate}
              onRemoveUpdate={handlers.onRemoveUpdate}
            />
          </div>
        </div>
      )}
    </section>
  )
}
