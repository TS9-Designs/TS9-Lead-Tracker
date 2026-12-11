import { useState } from 'react'
import { dialable, nameOf, useTeam } from '../lib/team'
import { LeadRequests } from './LeadRequests'
import {
  SOURCES,
  STAGES,
  STAGE_HINTS,
  bonusOf,
  defaultRate,
  followUpOf,
  money,
  paidTotal,
  todayStr,
  type Lead,
  type ProgressEntry,
  type Source,
  type Stage,
} from '../lib/leads'

interface Props {
  title: string
  hint: string
  empty: string
  rows: Lead[]
  updates: ProgressEntry[]
  onUpdate: (id: string, patch: Partial<Lead>) => void
  onRemove: (id: string) => void
  onAddUpdate: (leadId: string, body: string) => Promise<void>
  onRemoveUpdate: (id: string) => void
}

export const shortDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export const capturedLabel = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function Progress({ leadId, entries, onAdd, onRemove }: {
  leadId: string
  entries: ProgressEntry[]
  onAdd: Props['onAddUpdate']
  onRemove: Props['onRemoveUpdate']
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const sorted = [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  async function submit() {
    if (!text.trim() || busy) return
    setBusy(true)
    await onAdd(leadId, text)
    setText('')
    setBusy(false)
  }
  return (
    <div className="mt-4">
      <div className="text-caption text-muted">Progress so far. Add a line each time something happens: a call, a message, a price sent, a reply.</div>
      <div className="mt-1.5 flex gap-2">
        <textarea
          className="field min-h-10 flex-1 resize-y"
          rows={2}
          aria-label="New progress update"
          placeholder="e.g. Spoke on the call, sending a price on Thursday"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit() }}
        />
        <button className="btn btn-primary self-start" disabled={busy || !text.trim()} onClick={submit}>Add update</button>
      </div>
      {sorted.length === 0 ? (
        <p className="mt-2 text-muted">No updates yet.</p>
      ) : (
        <ul className="mt-2 grid gap-2">
          {sorted.map((u) => (
            <li key={u.id} className="border-l-2 border-line-strong pl-3">
              <div className="whitespace-pre-wrap">{u.body}</div>
              <div className="mt-0.5 flex items-center gap-2 text-caption text-muted">
                <span>{when(u.createdAt)}{u.author ? ` · ${u.author}` : ''}</span>
                <button className="cursor-pointer hover:text-danger" onClick={() => onRemove(u.id)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className="btn"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        } catch { /* clipboard blocked: the number is still on screen to select */ }
      }}
    >
      {done ? 'Copied' : 'Copy'}
    </button>
  )
}

/** Phone and email with one tap to call, write or copy, so nobody needs Mailchimp to reach a lead. */
export function ContactLine({ l }: { l: Lead }) {
  if (!l.phone && !l.email) return null
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-small">
      {l.phone && (
        <span className="flex items-center gap-2">
          <a className="font-medium text-accent underline-offset-2 hover:underline" href={`tel:${dialable(l.phone)}`}>{l.phone}</a>
          <CopyButton text={l.phone} label="phone number" />
        </span>
      )}
      {l.email && (
        <span className="flex min-w-0 items-center gap-2">
          <a className="truncate font-medium text-accent underline-offset-2 hover:underline" href={`mailto:${l.email}`}>{l.email}</a>
          <CopyButton text={l.email} label="email" />
        </span>
      )}
    </div>
  )
}

function Text({ lead, field, onUpdate, label, type = 'text' }: {
  lead: Lead
  field: 'leadDate' | 'sizeText' | 'location' | 'callDate' | 'email' | 'phone'
  onUpdate: Props['onUpdate']
  label: string
  type?: string
}) {
  return (
    <input
      key={lead[field] ?? ''}
      className="field text-fg"
      type={type}
      aria-label={`${label} for ${lead.name}`}
      defaultValue={lead[field] ?? ''}
      onBlur={(e) => {
        if (e.target.value !== (lead[field] ?? '')) onUpdate(lead.id, { [field]: e.target.value || (type === 'date' ? null : '') })
      }}
    />
  )
}

export function LeadRow({ l, entries, open, toggle, showReason, onUpdate, onRemove, onAddUpdate, onRemoveUpdate }: {
  l: Lead
  entries: ProgressEntry[]
  open: boolean
  toggle: () => void
  showReason?: boolean
  onUpdate: Props['onUpdate']
  onRemove: Props['onRemove']
  onAddUpdate: Props['onAddUpdate']
  onRemoveUpdate: Props['onRemoveUpdate']
}) {
  const paid = paidTotal(l)
  const latest = entries.reduce<ProgressEntry | null>((a, u) => (!a || u.createdAt > a.createdAt ? u : a), null)
  const flag = followUpOf(l, entries)
  const facts = [l.type, l.location, l.sizeText && `${l.sizeText} sq ft`, l.callDate && `Call ${shortDate(l.callDate)}`].filter(Boolean).join(' · ')
  return (
    <li className="border-b border-line last:border-0">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2 font-medium">
          <span
            className={`size-[7px] shrink-0 rounded-full ${flag ? 'bg-danger' : 'bg-line-strong'}`}
            role="img"
            aria-label={flag ? 'Needs follow-up' : 'On track'}
          />
          <span className="truncate">{l.name || '(no name)'}</span>
          {l.source === 'Repeat client' && (
            <span className="rounded-control border border-line-strong px-1.5 text-caption font-normal text-muted">repeat</span>
          )}
        </div>
        <select
          className="cell w-auto min-w-[8.5rem] cursor-pointer"
          aria-label={`Stage for ${l.name}`}
          title={STAGE_HINTS[l.stage]}
          value={l.stage}
          onChange={(e) => {
            const stage = e.target.value as Stage
            onUpdate(l.id, stage === 'Call booked' && !l.callDate ? { stage, callDate: todayStr() } : { stage })
          }}
        >
          {STAGES.map((s) => <option key={s} title={STAGE_HINTS[s]}>{s}</option>)}
        </select>

        <div className="min-w-0 text-small text-muted">
          {facts || 'No details yet'}
        </div>
        <div className="flex items-center justify-end gap-3 text-small text-muted">
          {l.capturedAt && <span className="tabular-nums" title="When this lead was captured">Came in {capturedLabel(l.capturedAt)}</span>}
          {paid > 0 && <span className="tabular-nums">{money(paid)} paid · bonus {money(bonusOf(l))}</span>}
          <button className="cursor-pointer rounded-control px-2 py-0.5 hover:text-fg" aria-expanded={open} onClick={toggle}>
            {open ? 'Close' : 'Details'}
          </button>
        </div>

        {(l.phone || l.email) && <div className="col-span-full"><ContactLine l={l} /></div>}
        {(showReason && flag) ? (
          <div className="col-span-full text-small text-danger">{flag.reason}</div>
        ) : latest ? (
          <div className="col-span-full min-w-0 truncate text-small text-muted" title={latest.body}>
            {when(latest.createdAt)}: {latest.body}
          </div>
        ) : null}
      </div>
      {open && <Details l={l} entries={entries} onUpdate={onUpdate} onRemove={onRemove} onAddUpdate={onAddUpdate} onRemoveUpdate={onRemoveUpdate} />}
    </li>
  )
}

export function Details({ l, entries, onUpdate, onRemove, onAddUpdate, onRemoveUpdate }: {
  l: Lead
  entries: ProgressEntry[]
  onUpdate: Props['onUpdate']
  onRemove: Props['onRemove']
  onAddUpdate: Props['onAddUpdate']
  onRemoveUpdate: Props['onRemoveUpdate']
}) {
  const [armed, setArmed] = useState(false)
  const team = useTeam()
  const label = 'grid gap-1 text-caption text-muted'
  return (
    <div className="border-t border-line bg-bg px-4 py-4">
      <div>
        <div className="mb-4"><ContactLine l={l} /></div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-5 gap-y-3.5">
          <label className={label}>Phone
            <Text lead={l} field="phone" type="tel" label="Phone" onUpdate={onUpdate} />
          </label>
          <label className={label}>Email
            <Text lead={l} field="email" type="email" label="Email" onUpdate={onUpdate} />
          </label>
          <label className={label}>Looked after by
            <select className="field text-fg" value={l.owner ?? ''} onChange={(e) => onUpdate(l.id, { owner: e.target.value || null })}>
              <option value="">Nobody yet</option>
              {[...new Set([...team, ...(l.owner ? [l.owner] : [])])].map((e) => <option key={e} value={e}>{nameOf(e)}</option>)}
            </select>
          </label>
          <label className={label}>Date it came in
            <Text lead={l} field="leadDate" type="date" label="Date" onUpdate={onUpdate} />
          </label>
          <label className={label}>Size
            <Text lead={l} field="sizeText" label="Size" onUpdate={onUpdate} />
          </label>
          <label className={label}>Where
            <Text lead={l} field="location" label="Location" onUpdate={onUpdate} />
          </label>
          <label className={label}>Call date
            <Text lead={l} field="callDate" type="date" label="Call date" onUpdate={onUpdate} />
          </label>
          <label className={label}>Bonus rate %
            <input
              key={l.rate}
              className="field text-fg"
              type="number"
              min={0}
              max={100}
              step={0.5}
              aria-label={`Bonus rate for ${l.name}`}
              defaultValue={l.rate}
              onBlur={(e) => {
                const r = Number(e.target.value)
                if (r !== l.rate) onUpdate(l.id, { rate: r })
              }}
            />
          </label>
          <label className={label}>Name
            <input key={l.name} className="field text-fg" defaultValue={l.name} onBlur={(e) => e.target.value !== l.name && onUpdate(l.id, { name: e.target.value })} />
          </label>
          <label className={label}>Source
            <select
              className="field text-fg"
              value={l.source}
              onChange={(e) => {
                const source = e.target.value as Source
                // Keep the rate in step with the rule unless it was set by hand.
                const wasDefault = l.rate === defaultRate(l.source)
                onUpdate(l.id, wasDefault ? { source, rate: defaultRate(source) } : { source })
              }}
            >
              {SOURCES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className={label}>Project type
            <input key={l.type} className="field text-fg" defaultValue={l.type} onBlur={(e) => e.target.value !== l.type && onUpdate(l.id, { type: e.target.value })} />
          </label>
          <label className={label}>Size band
            <select className="field text-fg" value={l.band} onChange={(e) => onUpdate(l.id, { band: e.target.value as Lead['band'] })}>
              <option value="big">Big (over 3,000 sq ft)</option>
              <option value="small">Smaller</option>
            </select>
          </label>
          <label className={`${label} col-span-full`}>Notes
            <textarea key={l.note} className="field min-h-16 resize-y text-fg" defaultValue={l.note} onBlur={(e) => e.target.value !== l.note && onUpdate(l.id, { note: e.target.value })} />
          </label>
        </div>

        <Progress leadId={l.id} entries={entries} onAdd={onAddUpdate} onRemove={onRemoveUpdate} />

        <LeadRequests leadId={l.id} />

        <div className="mt-5">
          <div className="text-caption text-muted">Payments the client has made. Bonus = rate × total paid.</div>
          {l.payments.map((p, i) => (
            <div key={`${i}-${p.date}-${p.amount}`} className="mt-1.5 grid grid-cols-[140px_140px_auto] items-center gap-2 max-sm:grid-cols-2">
              <input
                className="field" type="date" aria-label="Payment date" defaultValue={p.date}
                onBlur={(e) => e.target.value !== p.date && onUpdate(l.id, { payments: l.payments.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)) })}
              />
              <input
                className="field" type="number" min={0} step={0.01} aria-label="Amount paid" defaultValue={p.amount || ''}
                onBlur={(e) => Number(e.target.value) !== p.amount && onUpdate(l.id, { payments: l.payments.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) || 0 } : x)) })}
              />
              <button className="btn" onClick={() => onUpdate(l.id, { payments: l.payments.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          ))}
          <div className="mt-1.5 flex items-center gap-3">
            <button className="btn" onClick={() => onUpdate(l.id, { payments: [...l.payments, { date: todayStr(), amount: 0 }] })}>Add a payment</button>
            <span className="text-muted">Total paid: {money(paidTotal(l))}</span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <span className="text-muted">
            {l.updatedAt && `Last updated ${new Date(l.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`}
            {l.updatedBy && ` by ${l.updatedBy}`}
          </span>
          <button
            className="btn btn-danger"
            onClick={() => {
              if (!armed) {
                setArmed(true)
                setTimeout(() => setArmed(false), 4000)
              } else onRemove(l.id)
            }}
          >
            {armed ? 'Click again to delete' : 'Delete lead'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function LeadTable({ title, hint, empty, rows, updates, onUpdate, onRemove, onAddUpdate, onRemoveUpdate }: Props) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set())
  const total = rows.reduce((a, l) => a + bonusOf(l), 0)
  const sorted = [...rows].sort((a, b) => b.leadDate.localeCompare(a.leadDate))
  const toggle = (id: string) =>
    setOpenIds((cur) => {
      const n = new Set(cur)
      if (!n.delete(id)) n.add(id)
      return n
    })
  return (
    <section className="mt-9 min-w-0">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-lead font-semibold">{title} ({rows.length})</h2>
          <div className="text-caption text-muted">{hint}</div>
        </div>
        <div className="text-caption text-muted">Bonus on these: {money(total)}</div>
      </div>
      <div className="rounded-card border border-line bg-surface">
        {sorted.length === 0 ? (
          <div className="px-4 py-7 text-center text-muted">{empty}</div>
        ) : (
          <ul>
            {sorted.map((l) => (
              <LeadRow
                key={l.id}
                l={l}
                entries={updates.filter((u) => u.leadId === l.id)}
                open={openIds.has(l.id)}
                toggle={() => toggle(l.id)}
                onUpdate={onUpdate}
                onRemove={onRemove}
                onAddUpdate={onAddUpdate}
                onRemoveUpdate={onRemoveUpdate}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
