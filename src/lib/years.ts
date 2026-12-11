import { monthsWithData, summarize, type Lead, type MonthSummary } from './leads'

export interface MonthRow {
  month: string // YYYY-MM
  s: MonthSummary
}

/** The years that have anything in them, oldest first. */
export const yearsWithData = (leads: Lead[]) => [...new Set(monthsWithData(leads).map((m) => m.slice(0, 4)))]

/** One year's months, newest first, with their totals and the best month. */
export function summarizeYear(leads: Lead[], year: string) {
  const rows: MonthRow[] = monthsWithData(leads)
    .filter((m) => m.startsWith(year))
    .reverse()
    .map((month) => ({ month, s: summarize(leads, month) }))
  const sum = (f: (s: MonthSummary) => number) => rows.reduce((a, r) => a + f(r.s), 0)
  const total = {
    leads: sum((s) => s.leads.length),
    calls: sum((s) => s.calls),
    paid: sum((s) => s.clients),
    fees: sum((s) => s.fees),
    bonus: sum((s) => s.bonus),
  }
  // Best by money; before any money is logged, by the number of leads.
  const score = (r: MonthRow) => (total.fees ? r.s.fees : r.s.leads.length)
  const best = rows.reduce<MonthRow | null>((b, r) => (score(r) > (b ? score(b) : 0) ? r : b), null)
  return { rows, total, best }
}
