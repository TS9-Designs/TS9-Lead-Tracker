/** The facts kept for each competitor, in the order the table shows them. */
export const FIELDS = [
  { key: 'mep', label: 'MEP from' },
  { key: 'full_set', label: 'Full set from' },
  { key: 'turnaround', label: 'Turnaround' },
  { key: 'coverage', label: 'States and stamps' },
  { key: 'quote', label: 'How a buyer gets a price' },
] as const

export type Field = (typeof FIELDS)[number]['key']
export type Facts = Record<Field, string>

export interface Competitor extends Facts {
  id: string
  name: string
  domain: string
  position: number
  ours: boolean
  pages: string[]
  pageStatus: 'same' | 'changed' | 'failed' | null
  pageNote: string | null
  pageChangedAt: string | null
  checkedAt: string | null
  updatedAt: string
  updatedBy: string | null
}

export interface CompetitorChange {
  id: string
  competitorId: string
  field: Field
  oldValue: string
  newValue: string
  changedAt: string
  changedBy: string | null
}

const WEEK = 7 * 24 * 60 * 60 * 1000

/** The latest edit to one fact in the past week, shown beside it with the old value. */
export function recentChange(changes: CompetitorChange[], id: string, field: Field, now = Date.now()): CompetitorChange | null {
  let latest: CompetitorChange | null = null
  for (const c of changes) {
    if (c.competitorId !== id || c.field !== field) continue
    const at = Date.parse(c.changedAt)
    if (now - at > WEEK) continue
    if (!latest || at > Date.parse(latest.changedAt)) latest = c
  }
  return latest
}

/** The facts an edit actually changed, trimmed; an unchanged or blanked-to-same field is left out. */
export function changedFacts(before: Facts, after: Facts): { field: Field; oldValue: string; newValue: string }[] {
  return FIELDS.flatMap(({ key }) => {
    const next = after[key].trim()
    return next !== before[key].trim() ? [{ field: key, oldValue: before[key], newValue: next }] : []
  })
}

/** One line on what the weekly check last found for a competitor. */
export function checkLine(c: Pick<Competitor, 'ours' | 'pages' | 'pageStatus' | 'pageNote' | 'checkedAt'>, day: (iso: string) => string): string {
  if (c.ours) return 'Our own site'
  if (!c.pages.length) return 'Not checked automatically'
  if (!c.checkedAt) return 'Not checked yet'
  if (c.pageStatus === 'changed') return `Site changed ${day(c.checkedAt)}${c.pageNote ? `: ${c.pageNote}` : ''}`
  if (c.pageStatus === 'failed') return `Could not read the site ${day(c.checkedAt)}${c.pageNote ? `: ${c.pageNote}` : ''}`
  return `No change ${day(c.checkedAt)}`
}
