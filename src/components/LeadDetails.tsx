import { faCheck, faCopy, faEnvelope, faPhone, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { useContext, useState, type ReactNode } from 'react'
import {
  SOURCES,
  STAGES,
  STAGE_COLOR,
  STAGE_HINTS,
  QUICK_UPDATES,
  bonusOf,
  forwardTo,
  defaultRate,
  money,
  owedOf,
  paidTotal,
  stagePatch,
  todayStr,
  type Lead,
  type ProgressEntry,
  type Source,
  type Stage,
} from '../lib/leads'
import { mentionsIn, splitMentions, type Person } from '../lib/mentions'
import { PEOPLE } from '../lib/requests'
import { useRequests } from '../lib/requestsContext'
import { MembersContext, dialable, useNameOf, useTeam } from '../lib/team'
import { LeadHistory } from './LeadHistory'
import { LeadRequests } from './LeadRequests'
import { MentionBox } from './MentionBox'
import { Svg } from './Svg'

interface Props {
  l: Lead
  entries: ProgressEntry[]
  onUpdate: (id: string, patch: Partial<Lead>) => void
  onRemove: (id: string) => void
  onAddUpdate: (leadId: string, body: string) => Promise<boolean>
  /** Resolves true once saved. */
  onEditUpdate: (id: string, body: string) => Promise<boolean>
  onRemoveUpdate: (id: string) => void
}

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

const tileInput = 'w-full min-w-0 cursor-pointer text-ellipsis bg-transparent text-body font-medium text-fg outline-none'

function Section({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`px-5 py-5 ${className}`}>
      <h3 className="mb-3 text-caption font-semibold uppercase tracking-wider text-muted">{title}</h3>
      {children}
    </section>
  )
}

/** One detail: its name on the left, its value on the right. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-2 text-small text-muted">
      {label}
      {children}
    </label>
  )
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-0.5 rounded-card bg-soft px-3 pb-2 pt-2 text-caption text-muted ring-1 ring-line focus-within:ring-2 focus-within:ring-accent">
      {label}
      {children}
    </label>
  )
}

const SHORT: Partial<Record<Stage, string>> = { 'New lead': 'New', 'Proposal sent': 'Proposal', 'Paid / started': 'Paid', 'City approval': 'City' }
// Readable on each green, in both themes. Lost uses the theme's own text colour.
const ON_STAGE: Partial<Record<Stage, string>> = { 'City approval': '#ffffff' }

/** Every stage in order: click one to move the lead there. Done stages are tinted, the current one filled. */
function StageBar({ l, onUpdate }: { l: Lead; onUpdate: Props['onUpdate'] }) {
  const steps = STAGES.filter((s) => s !== 'Lost')
  const at = steps.indexOf(l.stage as (typeof steps)[number])
  const segment = (s: Stage, i: number) => {
    const current = s === l.stage
    const done = !current && i >= 0 && i < at
    return (
      <button
        key={s}
        aria-pressed={current}
        title={STAGE_HINTS[s]}
        onClick={() => !current && onUpdate(l.id, stagePatch(l, s))}
        className={`min-h-9 min-w-0 cursor-pointer truncate rounded-control px-2 text-caption font-medium hover:ring-2 hover:ring-line-strong ${current ? 'font-semibold' : done ? 'text-fg' : 'bg-soft text-muted'} ${s === 'Lost' || current ? 'md:flex-none md:px-3' : 'md:flex-1'} ${s === 'Lost' ? 'max-md:col-start-4' : ''}`}
        style={
          current ? { background: STAGE_COLOR[s], color: ON_STAGE[s] ?? (s === 'Lost' ? 'var(--fg)' : '#020617') }
          : done ? { background: `color-mix(in srgb, ${STAGE_COLOR[s]} 35%, var(--surface))` }
          : undefined
        }
      >
        <span>{SHORT[s] ?? s}</span>
        {current && SHORT[s] && <span className="sr-only"> ({s})</span>}
      </button>
    )
  }
  return (
    <div>
      {/* Two rows on a phone, so every stage can be named; one row on a computer. */}
      <div role="group" aria-label="Stage" className="grid grid-cols-4 gap-1 md:flex">
        {steps.map(segment)}
        <span className="hidden w-2 shrink-0 md:block" aria-hidden="true" />
        {segment('Lost', -1)}
      </div>
      <p className="mb-0 mt-1.5 text-caption text-muted">{STAGE_HINTS[l.stage]}</p>
    </div>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className="btn size-[34px] px-0"
      aria-label={done ? 'Copied' : `Copy ${label}`}
      title={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        } catch { /* clipboard blocked: the number is still on screen to select */ }
      }}
    >
      <Svg icon={done ? faCheck : faCopy} className="w-[1em]" />
    </button>
  )
}

/** Call, write or copy in one tap. */
function QuickActions({ l }: { l: Lead }) {
  if (!l.phone && !l.email) return <p className="m-0 text-small text-muted">No phone or email yet. Add them under Contact.</p>
  return (
    <div className="flex flex-wrap gap-2">
      {l.phone && (
        <span className="flex gap-1.5">
          <a className="btn btn-primary" href={`tel:${dialable(l.phone)}`}><Svg icon={faPhone} className="w-[1em]" />{l.phone}</a>
          <CopyButton text={l.phone} label="phone number" />
        </span>
      )}
      {l.email && (
        <span className="flex min-w-0 gap-1.5">
          <a className="btn min-w-0" href={`mailto:${l.email}`}><Svg icon={faEnvelope} className="w-[1em] shrink-0" /><span className="truncate">{l.email}</span></a>
          <CopyButton text={l.email} label="email" />
        </span>
      )}
    </div>
  )
}

/** A text field that saves when you move on from it. */
function Text({ lead, field, onUpdate, label, type = 'text', className = 'quiet' }: {
  lead: Lead
  field: 'name' | 'type' | 'note' | 'leadDate' | 'sizeText' | 'location' | 'callDate' | 'email' | 'phone'
  onUpdate: Props['onUpdate']
  label: string
  type?: string
  className?: string
}) {
  return (
    <input
      key={lead[field] ?? ''}
      className={className}
      type={type}
      aria-label={`${label} for ${lead.name}`}
      placeholder="Add…"
      defaultValue={lead[field] ?? ''}
      onBlur={(e) => {
        if (e.target.value !== (lead[field] ?? '')) onUpdate(lead.id, { [field]: e.target.value || (type === 'date' ? null : '') })
      }}
    />
  )
}

function Progress({ lead, entries, onAdd, onEdit, onRemove, onUpdate }: {
  lead: Lead
  entries: ProgressEntry[]
  onAdd: Props['onAddUpdate']
  onEdit: Props['onEditUpdate']
  onRemove: Props['onRemoveUpdate']
  onUpdate: Props['onUpdate']
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const nameOf = useNameOf()
  const { me, ask } = useRequests()
  const members = useContext(MembersContext)
  const people: Person[] = (members.length ? members.map((m) => m.email) : PEOPLE).map((email) => ({ email, name: nameOf(email) }))
  const others = people.filter((p) => p.email !== me?.toLowerCase())
  const sorted = [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const mine = (u: ProgressEntry) => !!me && u.author?.toLowerCase() === me.toLowerCase()
  async function submit() {
    if (!text.trim() || busy) return
    setBusy(true)
    const body = text
    // Not saved: keep the text to try again, and ask nobody about an update that isn't there.
    if (!(await onAdd(lead.id, body))) {
      setBusy(false)
      return
    }
    // Each person mentioned gets it as a request: at the top of their screen until done, and by email.
    for (const to of mentionsIn(body, others)) await ask(lead.id, to, body)
    // Keep anything typed while it was saving.
    setText((cur) => (cur === body ? '' : cur))
    setBusy(false)
  }
  async function save(u: ProgressEntry) {
    if (!editing || !editing.text.trim()) return
    const body = editing.text
    setEditing(null)
    if (body.trim() === u.body) return
    const saved = await onEdit(u.id, body)
    // Not saved: open it again with the changes, to try once more.
    if (!saved) return setEditing((cur) => cur ?? { id: u.id, text: body })
    // Only people newly mentioned are asked; the others were asked when it was first written.
    const before = mentionsIn(u.body, others)
    for (const to of mentionsIn(body, others)) if (!before.includes(to)) await ask(lead.id, to, body)
  }
  async function quick(q: (typeof QUICK_UPDATES)[number]) {
    if (busy) return
    setBusy(true)
    // The stage only moves along with a note that saved.
    const patch = (await onAdd(lead.id, q.body)) && forwardTo(lead, q.stage)
    if (patch) onUpdate(lead.id, patch)
    setBusy(false)
  }
  return (
    <>
      <div className="mb-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Quick updates">
        {QUICK_UPDATES.map((q) => {
          const moves = forwardTo(lead, q.stage)
          return (
            <button
              key={q.label}
              className="cursor-pointer rounded-button border border-line-strong px-3 py-1 text-caption font-medium text-fg hover:border-accent disabled:cursor-not-allowed disabled:opacity-50"
              disabled={busy}
              title={moves ? `Adds “${q.body}” and moves the lead to ${q.stage}` : `Adds “${q.body}”`}
              onClick={() => quick(q)}
            >
              {q.label}
              {moves && <span className="ml-1 text-muted" aria-hidden="true">→ {SHORT[q.stage] ?? q.stage}</span>}
            </button>
          )
        })}
      </div>
      <MentionBox
        label="New progress update"
        placeholder="A call, a message, a price sent, a reply… Type @ to ask someone"
        value={text}
        onChange={setText}
        onSubmit={() => void submit()}
        people={others}
      >
        <span className="text-caption text-muted max-sm:hidden">Ctrl or ⌘ + Enter</span>
        <button className="btn btn-primary" disabled={busy || !text.trim()} onClick={submit}>Add update</button>
      </MentionBox>
      {sorted.length === 0 ? (
        <p className="mb-0 mt-3 text-small text-muted">No updates yet.</p>
      ) : (
        <ol aria-label="Progress updates" className="relative mt-4 grid gap-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
          {sorted.map((u, i) => (
            <li key={u.id} className="relative pl-6">
              <span
                aria-hidden="true"
                className={`absolute left-0 top-1.5 size-[11px] rounded-full ring-4 ring-surface ${i === 0 ? 'bg-gold' : 'bg-line-strong'}`}
              />
              {editing?.id === u.id ? (
                <MentionBox
                  label="Edit update"
                  value={editing.text}
                  onChange={(t) => setEditing({ id: u.id, text: t })}
                  onSubmit={() => void save(u)}
                  onCancel={() => setEditing(null)}
                  people={others}
                  autoFocus
                >
                  <button className="btn" onClick={() => setEditing(null)}>Cancel</button>
                  <button className="btn btn-primary" disabled={!editing.text.trim()} onClick={() => void save(u)}>Save</button>
                </MentionBox>
              ) : (
                <>
                  <div className="whitespace-pre-wrap">
                    {splitMentions(u.body, people).map((part, j) =>
                      part.mention ? <span key={j} className="rounded-sm bg-accent-soft px-0.5 font-medium text-fg ring-1 ring-gold/40">{part.text}</span> : part.text,
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-caption text-muted">
                    <span>
                      {when(u.createdAt)}
                      {u.author ? ` · ${nameOf(u.author)}` : ''}
                      {u.editedAt && <span title={`Edited ${when(u.editedAt)}`}> · edited</span>}
                    </span>
                    {mine(u) && <button className="cursor-pointer hover:text-fg" onClick={() => setEditing({ id: u.id, text: u.body })}>Edit</button>}
                    <button className="cursor-pointer hover:text-danger" onClick={() => onRemove(u.id)}>Remove</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

function Money({ l, onUpdate }: { l: Lead; onUpdate: Props['onUpdate'] }) {
  const paid = paidTotal(l)
  const owed = owedOf(l)
  return (
    <>
      <dl className="mb-3 grid grid-cols-2 gap-2">
        <div className="rounded-card bg-good/10 px-3 py-2 ring-1 ring-good/25">
          <dt className="text-caption text-muted">Total paid</dt>
          <dd className="m-0 text-heading font-semibold tabular-nums text-good">{money(paid)}</dd>
          {l.quote ? <dd className="m-0 text-caption text-muted">of {money(l.quote)}</dd> : null}
        </div>
        <div className="rounded-card bg-accent-soft px-3 py-2 ring-1 ring-gold/40">
          <dt className="text-caption text-muted">Bonus</dt>
          <dd className="m-0 text-heading font-semibold tabular-nums">{money(bonusOf(l))}</dd>
        </div>
      </dl>
      {l.quote ? (
        <div className="mb-3">
          <div
            role="meter"
            aria-label="Paid so far"
            aria-valuemin={0}
            aria-valuemax={l.quote}
            aria-valuenow={Math.min(paid, l.quote)}
            aria-valuetext={`${money(paid)} of ${money(l.quote)}`}
            className="h-2 overflow-hidden rounded-full bg-line"
          >
            <div className="h-full rounded-full bg-good" style={{ width: `${Math.min(100, (paid / l.quote) * 100)}%` }} />
          </div>
          <div className="mt-1.5 text-small font-medium">
            {paid >= l.quote ? <span className="text-good">Paid in full</span>
              : owed > 0 ? <span>{money(owed)} still owed</span>
              : <span className="text-muted">{money(l.quote - paid)} to come once they start</span>}
          </div>
        </div>
      ) : null}
      <Row label="Price quoted">
        <input
          key={l.quote ?? ''}
          className="quiet"
          type="number"
          min={0}
          step={100}
          placeholder="Add…"
          aria-label={`Price quoted to ${l.name}`}
          defaultValue={l.quote ?? ''}
          onBlur={(e) => {
            const q = e.target.value === '' ? null : Math.max(0, Number(e.target.value))
            if (q !== l.quote) onUpdate(l.id, { quote: q })
          }}
        />
      </Row>
      <Row label="Bonus rate %">
        <input
          key={l.rate}
          className="quiet"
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
      </Row>
      <div className="mt-3 text-small text-muted">Payments</div>
      {l.payments.map((p, i) => (
        <div key={`${i}-${p.date}-${p.amount}`} className="mt-1.5 grid grid-cols-[minmax(0,1fr)_minmax(0,6.5rem)_auto] items-center gap-1.5">
          <input
            className="field" type="date" aria-label="Payment date" defaultValue={p.date}
            onBlur={(e) => e.target.value !== p.date && onUpdate(l.id, { payments: l.payments.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)) })}
          />
          <input
            className="field" type="number" min={0} step={0.01} aria-label="Amount paid" defaultValue={p.amount || ''}
            onBlur={(e) => Number(e.target.value) !== p.amount && onUpdate(l.id, { payments: l.payments.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) || 0 } : x)) })}
          />
          <button
            className="cursor-pointer rounded-control p-1.5 text-muted hover:text-danger"
            aria-label="Remove payment"
            onClick={() => onUpdate(l.id, { payments: l.payments.filter((_, j) => j !== i) })}
          >
            <Svg icon={faTrashCan} className="w-[1em]" />
          </button>
        </div>
      ))}
      <button
        className="mt-2 cursor-pointer text-small font-medium text-accent hover:underline"
        onClick={() => onUpdate(l.id, { payments: [...l.payments, { date: todayStr(), amount: 0 }] })}
      >
        + Add a payment
      </button>
    </>
  )
}

/**
 * Everything about one lead. On a phone it is one column: where it stands, what happened, the details, then notes.
 * On a wide screen the details move to a column on the right; `order` keeps the phone's sequence.
 */
export function Details({ l, entries, onUpdate, onRemove, onAddUpdate, onEditUpdate, onRemoveUpdate }: Props) {
  const [armed, setArmed] = useState(false)
  const team = useTeam()
  const nameOf = useNameOf()
  return (
    <div>
      <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="contents lg:flex lg:flex-col">
          <div className="order-1 grid gap-4 px-5 pb-5 pt-5">
            <StageBar l={l} onUpdate={onUpdate} />
            <QuickActions l={l} />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
              <Tile label="Call date">
                <Text lead={l} field="callDate" type="date" label="Call date" onUpdate={onUpdate} className={tileInput} />
              </Tile>
              <Tile label="Looked after by">
                <select className={tileInput} value={l.owner ?? ''} onChange={(e) => onUpdate(l.id, { owner: e.target.value || null })}>
                  <option value="">Nobody yet</option>
                  {[...new Set([...team, ...(l.owner ? [l.owner] : [])])].map((e) => <option key={e} value={e}>{nameOf(e)}</option>)}
                </select>
              </Tile>
            </div>
          </div>

          <Section title="Progress" className="order-2">
            <Progress lead={l} entries={entries} onAdd={onAddUpdate} onEdit={onEditUpdate} onRemove={onRemoveUpdate} onUpdate={onUpdate} />
          </Section>

          <Section title="Notes" className="order-4">
            <textarea
              key={l.note}
              className="field min-h-20 w-full resize-y"
              aria-label="Notes"
              placeholder="Anything worth remembering about this lead"
              defaultValue={l.note}
              onBlur={(e) => e.target.value !== l.note && onUpdate(l.id, { note: e.target.value })}
            />
          </Section>

          <Section title="Ask" className="order-5">
            <LeadRequests leadId={l.id} />
          </Section>

          <Section title="History" className="order-6">
            <LeadHistory lead={l} />
          </Section>
        </div>

        <aside className="order-3 border-y border-line bg-soft lg:order-none lg:border-y-0 lg:border-l">
          <Section title="Contact">
            <div className="grid gap-1">
              <Row label="Name"><Text lead={l} field="name" label="Name" onUpdate={onUpdate} /></Row>
              <Row label="Phone"><Text lead={l} field="phone" type="tel" label="Phone" onUpdate={onUpdate} /></Row>
              <Row label="Email"><Text lead={l} field="email" type="email" label="Email" onUpdate={onUpdate} /></Row>
            </div>
          </Section>

          <Section title="Project" className="border-t border-line">
            <div className="grid gap-1">
              <Row label="Project type"><Text lead={l} field="type" label="Project type" onUpdate={onUpdate} /></Row>
              <Row label="Where"><Text lead={l} field="location" label="Location" onUpdate={onUpdate} /></Row>
              <Row label="Size"><Text lead={l} field="sizeText" label="Size" onUpdate={onUpdate} /></Row>
              <Row label="Size band">
                <select className="quiet cursor-pointer" value={l.band} onChange={(e) => onUpdate(l.id, { band: e.target.value as Lead['band'] })}>
                  <option value="big">Big (over 3,000 sq ft)</option>
                  <option value="small">Smaller</option>
                </select>
              </Row>
              <Row label="Source">
                <select
                  className="quiet cursor-pointer"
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
              </Row>
              <Row label="Came in"><Text lead={l} field="leadDate" type="date" label="Date" onUpdate={onUpdate} /></Row>
            </div>
          </Section>

          <Section title="Money" className="border-t border-line">
            <Money l={l} onUpdate={onUpdate} />
          </Section>
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line px-5 py-3">
        <span className="text-caption text-muted">
          {l.updatedAt && `Last updated ${when(l.updatedAt)}`}
          {l.updatedBy && ` by ${nameOf(l.updatedBy)}`}
        </span>
        <button
          className={`inline-flex cursor-pointer items-center gap-2 rounded-button px-3 py-1.5 text-small font-medium text-danger hover:bg-danger/10 ${armed ? 'bg-danger/10' : ''}`}
          onClick={() => {
            if (!armed) {
              setArmed(true)
              setTimeout(() => setArmed(false), 4000)
            } else onRemove(l.id)
          }}
        >
          <Svg icon={faTrashCan} className="w-[1em]" />
          {armed ? 'Click again to delete' : 'Delete lead'}
        </button>
      </div>
    </div>
  )
}
