import { money, type Lead, type Payment } from './leads'
import { COLUMN, fromRow, type HistoryRow, type LeadRow, type RequestRow, type UpdateRow } from './rows'
import { nameOf, type Names } from './team'

export interface HistoryEntry {
  id: string
  leadId: string
  action: HistoryRow['action']
  changes: Record<string, unknown>
  changedBy: string | null
  changedAt: string
}

export const fromHistoryRow = (r: HistoryRow): HistoryEntry => ({
  id: r.id,
  leadId: r.lead_id,
  action: r.action,
  changes: r.changes ?? {},
  changedBy: r.changed_by,
  changedAt: r.changed_at,
})

type Field = keyof typeof COLUMN
const FIELD = Object.fromEntries(Object.entries(COLUMN).map(([k, c]) => [c, k])) as Record<string, Field>
interface Step { from: unknown; to: unknown }

const LABEL: Partial<Record<Field, string>> = {
  name: 'name', leadDate: 'date it came in', sizeText: 'size', type: 'project type', location: 'town', email: 'email', phone: 'phone',
}

/** Same value whatever order the database put an object's keys in. */
const same = (a: unknown, b: unknown) => stable(a) === stable(b)
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${k}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
  if (v === '' || v === undefined) return 'null'
  return typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v)) && !/^\d{4}-/.test(v)) ? String(Number(v)) : JSON.stringify(v)
}

const day = (d: unknown) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const quote = (v: unknown) => {
  const s = String(v)
  return `“${s.length > 40 ? `${s.slice(0, 39)}…` : s}”`
}

function paymentChange({ from, to }: Step) {
  const before = (from as Payment[] | null) ?? []
  const after = (to as Payment[] | null) ?? []
  return { added: after.filter((p) => !before.some((q) => same(p, q))), removed: before.filter((p) => !after.some((q) => same(p, q))) }
}

function phrase(field: Field | undefined, column: string, { from, to }: Step, names: Names): string {
  switch (field) {
    case 'stage':
      return `moved it from ${from} to ${to}`
    case 'callDate':
      return to ? `set the call for ${day(to)}` : 'cleared the call date'
    case 'owner':
      return to ? `gave it to ${nameOf(String(to), names)}` : `took it off ${nameOf(String(from), names)}`
    case 'rate':
      return `changed the bonus rate from ${Number(from)}% to ${Number(to)}%`
    case 'source':
      return `changed the source from ${from} to ${to}`
    case 'band':
      return `marked it as a ${to} project`
    case 'note':
      return 'edited the notes'
    case 'quote':
      if (to == null) return 'cleared the price quoted'
      return from == null ? `set the price quoted to ${money(Number(to))}` : `changed the price quoted from ${money(Number(from))} to ${money(Number(to))}`
    case 'payments': {
      const { added, removed } = paymentChange({ from, to })
      if (added.length === 1 && !removed.length) return `added a payment of ${money(Number(added[0].amount) || 0)}`
      if (removed.length === 1 && !added.length) return `removed a payment of ${money(Number(removed[0].amount) || 0)}`
      return 'changed the payments'
    }
  }
  const label = (field && LABEL[field]) ?? column.replace(/_/g, ' ')
  if (!to) return `cleared the ${label}`
  return from ? `changed the ${label} from ${quote(from)} to ${quote(to)}` : `added the ${label} ${quote(to)}`
}

const list = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`)

/** "Nadif" for nadif@ts9designs.com; "Cal.com" as it is. */
export const person = (email: string | null, names: Names = {}) => {
  const n = email ? nameOf(email, names) : ''
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'Someone'
}

/** "Nadif moved it from Contacted to Proposal sent and set the call for Wed, Dec 16" */
export function describe(e: HistoryEntry, names: Names = {}): string {
  const who = person(e.changedBy, names)
  if (e.action === 'created') return `${who} added this lead`
  if (e.action === 'restored') return `${who} brought this lead back`
  if (e.action === 'deleted') return `${who} deleted this lead`
  const steps = Object.entries(e.changes as Record<string, Step>)
  return `${who} ${list(steps.map(([column, step]) => phrase(FIELD[column], column, step, names)))}`
}

/**
 * What to save to undo a change, or null when it can't be undone: when something about it has changed again
 * since, putting the old value back would also wipe out that later change.
 */
export function undoPatch(e: HistoryEntry, lead: Lead | undefined): Partial<Lead> | null {
  if (e.action !== 'changed' || !lead) return null
  const patch: Record<string, unknown> = {}
  for (const [column, step] of Object.entries(e.changes as Record<string, Step>)) {
    const field = FIELD[column]
    if (!field || !same(lead[field], step.to)) return null
    patch[field] =
      field === 'rate' ? Number(step.from)
      : field === 'quote' ? (step.from == null ? null : Number(step.from))
      : (step.from ?? (field === 'callDate' || field === 'owner' ? null : ''))
  }
  return Object.keys(patch).length ? (patch as Partial<Lead>) : null
}

export interface Deleted {
  entry: HistoryEntry
  lead: Lead
  row: LeadRow
  updates: UpdateRow[]
  requests: RequestRow[]
}

/** Leads deleted in the last 30 days that haven't been brought back, newest first. */
export function recentlyDeleted(history: HistoryEntry[], leads: Lead[], now = new Date()): Deleted[] {
  const since = new Date(now.getTime() - 30 * 864e5).toISOString()
  const here = new Set(leads.map((l) => l.id))
  const seen = new Set<string>()
  return history
    .filter((e) => e.action === 'deleted' && e.changedAt >= since)
    .sort((a, b) => b.changedAt.localeCompare(a.changedAt))
    .filter((e) => !here.has(e.leadId) && !seen.has(e.leadId) && seen.add(e.leadId))
    .flatMap((entry) => {
      const row = entry.changes.lead as LeadRow | undefined
      if (!row) return []
      return [{ entry, row, lead: fromRow(row), updates: (entry.changes.updates as UpdateRow[] | undefined) ?? [], requests: (entry.changes.requests as RequestRow[] | undefined) ?? [] }]
    })
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** One sentence per person on what they did, busiest first: "Nadif moved 3 leads to Proposal sent and added 2 payments worth $4,500". */
export function activitySummary(entries: HistoryEntry[], names: Names = {}): { who: string; text: string }[] {
  const people = new Map<string, HistoryEntry[]>()
  for (const e of entries) people.set(person(e.changedBy, names), [...(people.get(person(e.changedBy, names)) ?? []), e])
  return [...people.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([who, mine]) => {
      const moves = new Map<string, number>()
      let paid = 0
      let payments = 0
      let other = 0
      for (const e of mine.filter((x) => x.action === 'changed')) {
        const steps = e.changes as Record<string, Step>
        const added = steps.payments ? paymentChange(steps.payments).added : []
        if (steps.stage) moves.set(String(steps.stage.to), (moves.get(String(steps.stage.to)) ?? 0) + 1)
        payments += added.length
        paid += added.reduce((n, p) => n + (Number(p.amount) || 0), 0)
        if (!steps.stage && !added.length) other++
      }
      const n = (action: HistoryEntry['action']) => mine.filter((x) => x.action === action).length
      const parts = [
        ...(n('created') ? [`added ${count(n('created'), 'lead')}`] : []),
        ...[...moves].sort((a, b) => b[1] - a[1]).map(([stage, k]) => `moved ${count(k, 'lead')} to ${stage}`),
        ...(payments ? [`added ${count(payments, 'payment')} worth ${money(paid)}`] : []),
        ...(n('deleted') ? [`deleted ${count(n('deleted'), 'lead')}`] : []),
        ...(n('restored') ? [`brought back ${count(n('restored'), 'lead')}`] : []),
        ...(other ? [`made ${count(other, 'other edit')}`] : []),
      ]
      return { who, text: `${who} ${list(parts)}.` }
    })
}

/** The lead's name for the feed, even once it's deleted. */
export function leadNameFor(e: HistoryEntry, leads: Lead[], history: HistoryEntry[]): string {
  const here = leads.find((l) => l.id === e.leadId)
  if (here) return here.name || '(no name)'
  const gone = history.find((h) => h.leadId === e.leadId && h.action === 'deleted')?.changes.lead as LeadRow | undefined
  return gone?.name || 'A deleted lead'
}
