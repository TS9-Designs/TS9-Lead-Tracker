import { useEffect, useMemo, useState } from 'react'
import { Details, capturedLabel, shortDate } from './LeadTable'
import { StageBar } from './StageBar'
import { dialable, initialOf, nameOf } from '../lib/team'
import { openRequests } from '../lib/requests'
import { useRequests } from '../lib/requestsContext'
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
  onReorder: (patches: { id: string; position: number }[]) => void
  me: string | null
  openId: string | null
  onOpen: (id: string | null) => void
}

const stagePatch = (l: Lead, stage: Stage): Partial<Lead> =>
  stage === 'Call booked' && !l.callDate ? { stage, callDate: todayStr() } : { stage }

const newest = (a: Lead, b: Lead) => (b.capturedAt ?? `${b.leadDate}T00:00`).localeCompare(a.capturedAt ?? `${a.leadDate}T00:00`)

/** Hand-ordered cards first, in their saved order; cards nobody has placed yet sit above them, newest first. */
const inOrder = (a: Lead, b: Lead) => {
  if (a.position === null && b.position === null) return newest(a, b)
  if (a.position === null) return -1
  if (b.position === null) return 1
  return a.position - b.position
}

const COMPACT_KEY = 'ts9-board-compact'
const readCompact = () => {
  try { return localStorage.getItem(COMPACT_KEY) === '1' } catch { return false }
}

const chip = 'cursor-pointer rounded-card border border-line px-3.5 py-1.5 text-muted aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent'

/** One column per stage; each lead is a card. Drag a card to another column, or use its stage menu. */
export function Board({ leads, updates, onReorder, me, openId, onOpen: setOpenId, ...handlers }: Props) {
  const [bigOnly, setBigOnly] = useState(false)
  const [mineOnly, setMineOnly] = useState(false)
  const [compact, setCompact] = useState(readCompact)
  const [dropAt, setDropAt] = useState<{ id: string; after: boolean } | null>(null)
  const [over, setOver] = useState<Stage | null>(null)
  const { requests } = useRequests()
  const asked = useMemo(() => new Set(openRequests(requests).map((r) => r.leadId)), [requests])

  const shown = useMemo(
    () => leads.filter((l) => (!bigOnly || l.band === 'big') && (!mineOnly || l.owner === me)),
    [leads, bigOnly, mineOnly, me],
  )

  /** Move a card to a column and, optionally, next to another card, then save the order. */
  function place(id: string, stage: Stage, anchor: { id: string; after: boolean } | null) {
    const lead = leads.find((l) => l.id === id)
    if (!lead) return
    const col = leads.filter((l) => l.stage === stage && l.id !== id).sort(inOrder)
    let at = col.length
    if (anchor) {
      const i = col.findIndex((l) => l.id === anchor.id)
      if (i >= 0) at = anchor.after ? i + 1 : i
    }
    col.splice(at, 0, lead)
    // Number the whole column 1000 apart so there is always room between neighbours.
    const patches = col
      .map((l, i) => ({ id: l.id, position: (i + 1) * 1000 }))
      .filter((p) => leads.find((l) => l.id === p.id)?.position !== p.position)
    if (lead.stage !== stage) {
      handlers.onUpdate(id, { ...stagePatch(lead, stage), position: patches.find((p) => p.id === id)?.position ?? lead.position })
      onReorder(patches.filter((p) => p.id !== id))
    } else onReorder(patches)
  }

  const toggleCompact = () =>
    setCompact((v) => {
      try { localStorage.setItem(COMPACT_KEY, v ? '0' : '1') } catch { /* ignore */ }
      return !v
    })
  const open = leads.find((l) => l.id === openId) ?? null

  useEffect(() => {
    if (!openId) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpenId(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openId, setOpenId])

  return (
    <section className="mt-6 min-w-0" aria-label="Pipeline board">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">Pipeline ({shown.length})</h2>
          <div className="text-xs text-muted">Drag a card to another column, or up and down to reorder. On a phone, use the menu on the card. Click a name for details.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {me && <button aria-pressed={mineOnly} onClick={() => setMineOnly((v) => !v)} className={chip}>My leads</button>}
          <button aria-pressed={bigOnly} onClick={() => setBigOnly((v) => !v)} className={chip}>Big projects only</button>
          <button aria-pressed={compact} onClick={toggleCompact} className={chip}>Compact cards</button>
        </div>
      </div>

      <div className="flex snap-x gap-0 overflow-x-auto rounded-card border border-line bg-surface">
        {STAGES.filter((s) => s !== 'Lost').map((stage) => {
          const col = shown.filter((l) => l.stage === stage).sort(inOrder)
          return (
            <div
              key={stage}
              className={`min-w-[236px] flex-1 snap-start border-t-2 ${stage === 'Paid / started' ? 'border-t-gold' : 'border-t-transparent'} border-r border-line last:border-r-0 ${over === stage ? 'bg-accent-soft' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setOver(stage) }}
              onDragLeave={() => setOver((s) => (s === stage ? null : s))}
              onDrop={(e) => {
                e.preventDefault()
                setOver(null)
                const id = e.dataTransfer.getData('text/plain')
                setDropAt(null)
                if (id) place(id, stage, null)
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
                      onDragEnd={() => { setDropAt(null); setOver(null) }}
                      onDragOver={(e) => {
                        e.preventDefault()
                        const r = e.currentTarget.getBoundingClientRect()
                        setDropAt({ id: l.id, after: e.clientY > r.top + r.height / 2 })
                      }}
                      onDrop={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        const id = e.dataTransfer.getData('text/plain')
                        const at = dropAt
                        setDropAt(null)
                        setOver(null)
                        if (id && id !== l.id) place(id, stage, at && at.id === l.id ? at : { id: l.id, after: false })
                      }}
                      className={`rounded-xl border border-line bg-bg px-2.5 py-2 text-[13px] ${dropAt?.id === l.id ? (dropAt.after ? 'border-b-2 border-b-accent' : 'border-t-2 border-t-accent') : ''}`}
                    >
                      <div className="flex items-center gap-2">
                        <button
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left font-medium hover:text-accent"
                          onClick={() => setOpenId(l.id)}
                        >
                          <span
                            className={`size-[7px] shrink-0 rounded-full ${flag ? 'bg-danger' : 'bg-line-strong'}`}
                            role="img"
                            aria-label={flag ? 'Needs follow-up' : 'On track'}
                          />
                          <span className="truncate">{l.name || '(no name)'}</span>
                        </button>
                        {asked.has(l.id) && <span className="shrink-0 rounded-[10px] bg-accent-soft px-1.5 text-[11px] text-accent" title="A request is waiting on this lead">asked</span>}
                        {l.owner && (
                          <span
                            title={`Looked after by ${nameOf(l.owner)}`}
                            className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[10px] font-semibold text-bg"
                          >
                            {initialOf(l.owner)}
                          </span>
                        )}
                      </div>
                      {!compact && facts && <div className="mt-0.5 line-clamp-2 text-xs text-muted">{facts}</div>}
                      <div className="mt-0.5 text-xs text-muted">
                        {[l.callDate && `Call ${shortDate(l.callDate)}`, l.capturedAt ? capturedLabel(l.capturedAt) : shortDate(l.leadDate), paid > 0 && `${money(paid)} paid`].filter(Boolean).join(' · ')}
                      </div>
                      <StageBar stage={l.stage} label={!compact} />
                      {!compact && l.phone && (
                        <a className="mt-0.5 block text-xs font-medium text-accent hover:underline" href={`tel:${dialable(l.phone)}`}>{l.phone}</a>
                      )}
                      {flag && <div className="mt-1 text-xs text-danger">{flag.reason}</div>}
                      {!compact && (
                        <select
                          className="cell mt-1.5 text-xs text-muted"
                          aria-label={`Stage for ${l.name}`}
                          value={l.stage}
                          onChange={(e) => handlers.onUpdate(l.id, stagePatch(l, e.target.value as Stage))}
                        >
                          {STAGES.map((s) => <option key={s}>{s}</option>)}
                        </select>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>

      {(() => {
        const lost = shown.filter((l) => l.stage === 'Lost').sort(newest)
        return (
          <details className="mt-3 rounded-card border border-line bg-surface px-4">
            <summary className="cursor-pointer py-2.5 text-muted">Lost ({lost.length}), folded away</summary>
            {lost.length === 0 ? <p className="pb-3 text-xs text-muted">Nobody here.</p> : (
              <ul className="pb-3 text-[13px]">
                {lost.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-1">
                    <button className="min-w-0 cursor-pointer truncate text-left hover:text-accent" onClick={() => setOpenId(l.id)}>{l.name || '(no name)'}</button>
                    <span className="shrink-0 text-xs text-muted">{l.capturedAt ? capturedLabel(l.capturedAt) : shortDate(l.leadDate)}</span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )
      })()}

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
