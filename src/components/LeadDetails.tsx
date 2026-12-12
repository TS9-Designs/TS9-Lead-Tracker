import { useState, type ReactNode } from 'react'
import {
  SOURCES,
  STAGES,
  STAGE_HINTS,
  bonusOf,
  defaultRate,
  money,
  paidTotal,
  stagePatch,
  todayStr,
  type Lead,
  type ProgressEntry,
  type Source,
  type Stage,
} from '../lib/leads'
import { dialable, nameOf, useTeam } from '../lib/team'
import { LeadRequests } from './LeadRequests'

interface Props {
  l: Lead
  entries: ProgressEntry[]
  onUpdate: (id: string, patch: Partial<Lead>) => void
  onRemove: (id: string) => void
  onAddUpdate: (leadId: string, body: string) => Promise<void>
  onRemoveUpdate: (id: string) => void
}

const label = 'grid gap-1 text-caption text-muted'
const fields = 'grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-5 gap-y-3.5'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line px-4 py-4">
      <h3 className="mb-3 text-small font-semibold">{title}</h3>
      {children}
    </section>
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

/** Phone and email with one tap to call, write or copy. */
function ContactLine({ l }: { l: Lead }) {
  if (!l.phone && !l.email) return <p className="m-0 text-small text-muted">No phone or email yet. Add them under Contact.</p>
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

/** A text field that saves when you move on from it. */
function Text({ lead, field, onUpdate, label, type = 'text' }: {
  lead: Lead
  field: 'name' | 'type' | 'note' | 'leadDate' | 'sizeText' | 'location' | 'callDate' | 'email' | 'phone'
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
    <>
      <div className="flex flex-wrap gap-2">
        <textarea
          className="field min-h-10 min-w-0 flex-1 basis-60 resize-y"
          rows={2}
          aria-label="New progress update"
          placeholder="A call, a message, a price sent, a reply…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit() }}
        />
        <button className="btn btn-primary self-start" disabled={busy || !text.trim()} onClick={submit}>Add update</button>
      </div>
      {sorted.length === 0 ? (
        <p className="mb-0 mt-2 text-muted">No updates yet.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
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
    </>
  )
}

/** Everything about one lead: where it stands first, then what happened, then the details. */
export function Details({ l, entries, onUpdate, onRemove, onAddUpdate, onRemoveUpdate }: Props) {
  const [armed, setArmed] = useState(false)
  const team = useTeam()
  return (
    <div>
      <div className="grid gap-4 px-4 pb-4">
        <ContactLine l={l} />
        <div className={fields}>
          <label className={label}>Stage
            <select
              className="field text-fg"
              value={l.stage}
              title={STAGE_HINTS[l.stage]}
              onChange={(e) => onUpdate(l.id, stagePatch(l, e.target.value as Stage))}
            >
              {STAGES.map((s) => <option key={s} title={STAGE_HINTS[s]}>{s}</option>)}
            </select>
          </label>
          <label className={label}>Call date
            <Text lead={l} field="callDate" type="date" label="Call date" onUpdate={onUpdate} />
          </label>
          <label className={label}>Looked after by
            <select className="field text-fg" value={l.owner ?? ''} onChange={(e) => onUpdate(l.id, { owner: e.target.value || null })}>
              <option value="">Nobody yet</option>
              {[...new Set([...team, ...(l.owner ? [l.owner] : [])])].map((e) => <option key={e} value={e}>{nameOf(e)}</option>)}
            </select>
          </label>
        </div>
      </div>

      <Section title="Progress">
        <Progress leadId={l.id} entries={entries} onAdd={onAddUpdate} onRemove={onRemoveUpdate} />
      </Section>

      <Section title="Contact">
        <div className={fields}>
          <label className={label}>Name<Text lead={l} field="name" label="Name" onUpdate={onUpdate} /></label>
          <label className={label}>Phone<Text lead={l} field="phone" type="tel" label="Phone" onUpdate={onUpdate} /></label>
          <label className={label}>Email<Text lead={l} field="email" type="email" label="Email" onUpdate={onUpdate} /></label>
        </div>
      </Section>

      <Section title="Project">
        <div className={fields}>
          <label className={label}>Project type<Text lead={l} field="type" label="Project type" onUpdate={onUpdate} /></label>
          <label className={label}>Where<Text lead={l} field="location" label="Location" onUpdate={onUpdate} /></label>
          <label className={label}>Size<Text lead={l} field="sizeText" label="Size" onUpdate={onUpdate} /></label>
          <label className={label}>Size band
            <select className="field text-fg" value={l.band} onChange={(e) => onUpdate(l.id, { band: e.target.value as Lead['band'] })}>
              <option value="big">Big (over 3,000 sq ft)</option>
              <option value="small">Smaller</option>
            </select>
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
          <label className={label}>Date it came in<Text lead={l} field="leadDate" type="date" label="Date" onUpdate={onUpdate} /></label>
        </div>
      </Section>

      <Section title="Money">
        <label className={`${label} max-w-44`}>Bonus rate %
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
        <div className="mt-4 text-caption text-muted">Payments the client has made</div>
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
            <button className="btn justify-self-start" onClick={() => onUpdate(l.id, { payments: l.payments.filter((_, j) => j !== i) })}>Remove</button>
          </div>
        ))}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button className="btn" onClick={() => onUpdate(l.id, { payments: [...l.payments, { date: todayStr(), amount: 0 }] })}>Add a payment</button>
          <span className="text-muted">Total paid: {money(paidTotal(l))} · bonus {money(bonusOf(l))}</span>
        </div>
      </Section>

      <Section title="Notes">
        <textarea
          key={l.note}
          className="field min-h-16 w-full resize-y text-fg"
          aria-label="Notes"
          defaultValue={l.note}
          onBlur={(e) => e.target.value !== l.note && onUpdate(l.id, { note: e.target.value })}
        />
      </Section>

      <Section title="Ask">
        <LeadRequests leadId={l.id} />
      </Section>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-4 py-4">
        <span className="text-caption text-muted">
          {l.updatedAt && `Last updated ${when(l.updatedAt)}`}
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
  )
}
