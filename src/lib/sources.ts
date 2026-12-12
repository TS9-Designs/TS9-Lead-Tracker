import { PAID_STAGES, SOURCES, paidTotal, type Lead, type Source } from './leads'

export interface SourceRow {
  source: Source
  leads: number
  /** Leads that went on to pay. */
  paid: number
  /** Everything those leads have paid so far, whenever they paid it. */
  fees: number
}

/** A source needs this many leads before its share that pay is worth calling out. */
export const ENOUGH = 3

/** For the leads that came in during `year`: how many each source brought, how many paid, and what they paid. */
export function bySource(leads: Lead[], year: string) {
  const rows: SourceRow[] = SOURCES.map((source) => {
    const mine = leads.filter((l) => l.source === source && l.leadDate.startsWith(year))
    return {
      source,
      leads: mine.length,
      paid: mine.filter((l) => PAID_STAGES.includes(l.stage) || paidTotal(l) > 0).length,
      fees: mine.reduce((n, l) => n + paidTotal(l), 0),
    }
  })
    .filter((r) => r.leads > 0)
    .sort((a, b) => b.fees - a.fees || b.leads - a.leads)

  const share = (r: SourceRow) => r.paid / r.leads
  const converts = rows.filter((r) => r.leads >= ENOUGH && r.paid > 0).sort((a, b) => share(b) - share(a) || b.leads - a.leads)[0] ?? null
  const earns = rows[0]?.fees ? rows[0] : null
  return { rows, converts, earns }
}
