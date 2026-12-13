import { money, type Lead, type Payment } from './leads'
import { COLUMN, fromRow, type HistoryRow, type LeadRow, type UpdateRow } from './rows'
import { nameOf } from './team'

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

function phrase(field: Field | undefined, column: string, { from, to }: Step): string {
  switch (field) {
    case 'stage':
      return `moved it from ${from} to ${to}`
    case 'callDate':
      return to ? `set the call for ${day(to)}` : 'cleared the call date'
    case 'owner':
      return to ? `gave it to ${nameOf(String(to))}` : `took it off ${nameOf(String(from))}`
    case 'rate':
      return `changed the bonus rate from ${Number(from)}% to ${Number(to)}%`
    case 'source':
      return `changed the source from ${from} to ${to}`
    case 'band':
      return `marked it as a ${to} project`
    case 'note':
      return 'edited the notes'
    case 'payments': {
      const before = (from as Payment[] | null) ?? []
      const after = (to as Payment[] | null) ?? []
      const added = after.filter((p) => !before.some((q) => same(p, q)))
      const removed = before.filter((p) => !after.some((q) => same(p, q)))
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
export const person = (email: string | null) => {
  const n = email ? nameOf(email) : ''
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'Someone'
}

/** "Nadif moved it from Contacted to Proposal sent and set the call for Wed, Dec 16" */
export function describe(e: HistoryEntry): string {
  const who = person(e.changedBy)
  if (e.action === 'created') return `${who} added this lead`
  if (e.action === 'restored') return `${who} brought this lead back`
  if (e.action === 'deleted') return `${who} deleted this lead`
  const steps = Object.entries(e.changes as Record<string, Step>)
  return `${who} ${list(steps.map(([column, step]) => phrase(FIELD[column], column, step)))}`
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
    patch[field] = field === 'rate' ? Number(step.from) : (step.from ?? (field === 'callDate' || field === 'owner' ? null : ''))
  }
  return Object.keys(patch).length ? (patch as Partial<Lead>) : null
}

export interface Deleted {
  entry: HistoryEntry
  lead: Lead
  row: LeadRow
  updates: UpdateRow[]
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
      return [{ entry, row, lead: fromRow(row), updates: (entry.changes.updates as UpdateRow[] | undefined) ?? [] }]
    })
}
