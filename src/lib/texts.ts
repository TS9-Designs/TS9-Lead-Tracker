import { PAID_STAGES, paidTotal, type Lead, type Stage } from './leads'

/** The source a lead gets when it came in as a reply to one of our texts. */
export const FROM_TEXTS = 'SMS reply'

/** Stages that mean a call was booked, or the lead got past that point. */
const BOOKED: Stage[] = ['Call booked', 'Proposal sent', 'Paid / started', 'City approval']

/** How many months the card looks back over, this one included. */
export const MONTHS = 6

export interface TextsSummary {
  /** Leads from texts in each of the last six months, oldest first, ending with this month. */
  months: { month: string; leads: number }[]
  thisMonth: number
  /** Last month up to the same day, so early in a month the comparison is fair. */
  lastMonthSoFar: number
  /** Their share of all leads this month, or null when there are none. */
  share: number | null
  /** Over the six months: */
  leads: number
  booked: number
  paid: number
  /** Everything those leads have paid so far, whenever they paid it. */
  fees: number
}

const monthsBack = (today: string, n: number) => {
  const [y, m] = today.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1))
    return d.toISOString().slice(0, 7)
  })
}

/** How the leads that replied to a text are doing, from the tracker's own records. `today` is YYYY-MM-DD. */
export function textsSummary(leads: Lead[], today: string): TextsSummary {
  const months = monthsBack(today, MONTHS)
  const thisYM = months[MONTHS - 1]
  const lastYM = months[MONTHS - 2]
  const day = today.slice(8, 10)
  const texts = leads.filter((l) => l.source === FROM_TEXTS)
  const recent = texts.filter((l) => l.leadDate.slice(0, 7) >= months[0] && l.leadDate <= today)
  const thisMonth = texts.filter((l) => l.leadDate.startsWith(thisYM) && l.leadDate <= today).length
  const allThisMonth = leads.filter((l) => l.leadDate.startsWith(thisYM) && l.leadDate <= today).length
  return {
    months: months.map((month) => ({ month, leads: recent.filter((l) => l.leadDate.startsWith(month)).length })),
    thisMonth,
    lastMonthSoFar: texts.filter((l) => l.leadDate.startsWith(lastYM) && l.leadDate.slice(8, 10) <= day).length,
    share: allThisMonth ? thisMonth / allThisMonth : null,
    leads: recent.length,
    booked: recent.filter((l) => !!l.callDate || BOOKED.includes(l.stage)).length,
    paid: recent.filter((l) => PAID_STAGES.includes(l.stage) || paidTotal(l) > 0).length,
    fees: recent.reduce((n, l) => n + paidTotal(l), 0),
  }
}
