import { PAID_STAGES, paidTotal, type Lead, type Stage } from './leads'
import type { TextSend } from './mailchimp'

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

/** How many weeks of sending the card shows, this one included. */
export const WEEKS = 8
const DAY = 86_400_000

export interface SendWeek {
  /** The first day of the week, YYYY-MM-DD. Weeks are the seven days up to now, then the seven before, and so on. */
  from: string
  texts: number
  sends: number
}

/** Texts sent in each of the last eight weeks, oldest first, ending with the last seven days. */
export function sendWeeks(sends: TextSend[], now: Date): SendWeek[] {
  const weeks = Array.from({ length: WEEKS }, (_, i) => ({
    from: new Date(now.getTime() - (WEEKS - i) * 7 * DAY + DAY).toLocaleDateString('en-CA'),
    texts: 0,
    sends: 0,
  }))
  for (const s of sends) {
    const ago = Math.floor((now.getTime() - Date.parse(s.sentAt)) / (7 * DAY))
    const w = weeks[WEEKS - 1 - ago]
    if (ago < 0 || !w) continue
    w.texts += s.texts
    w.sends += 1
  }
  return weeks
}

/** The team's Mailchimp SMS plan: credits each month, and the day of the month they renew. */
export interface SmsPlan {
  credits: number
  renewDay: number
}

const onDay = (y: number, m: number, day: number) => {
  // A plan that renews on the 31st renews on the last day of shorter months.
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(day, last))).toISOString().slice(0, 10)
}

export interface Credits {
  used: number
  left: number
  /** When this month's credits started, and when they renew. YYYY-MM-DD. */
  since: string
  renews: string
}

/**
 * An estimate of the credits left this plan month: the allowance less one credit for every text sent since it
 * renewed. Long texts and pictures take more than one credit each, so Mailchimp's own figure can be lower.
 */
export function creditsLeft(sends: TextSend[], plan: SmsPlan, today: string): Credits {
  const [y, m] = today.split('-').map(Number)
  const thisMonth = onDay(y, m - 1, plan.renewDay)
  const since = today >= thisMonth ? thisMonth : onDay(y, m - 2, plan.renewDay)
  const [sy, sm] = since.split('-').map(Number)
  const renews = onDay(sy, sm, plan.renewDay)
  const used = sends.filter((s) => new Date(s.sentAt).toLocaleDateString('en-CA') >= since).reduce((n, s) => n + s.texts, 0)
  return { used, left: Math.max(0, plan.credits - used), since, renews }
}
