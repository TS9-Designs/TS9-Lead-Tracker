import type { CameFrom } from './cameFrom'

export const STAGES = [
  'New lead',
  'Contacted',
  'Call booked',
  'Proposal sent',
  'Paid / started',
  'City approval',
  'Lost',
] as const
export type Stage = (typeof STAGES)[number]

/** Clients who have paid: the work is under way, so nobody needs to chase them for a sale. */
export const PAID_STAGES: Stage[] = ['Paid / started', 'City approval']

/** Each stage's colour: greener as a lead gets closer to paying. */
export const STAGE_COLOR: Record<Stage, string> = {
  'New lead': 'var(--step-1)',
  Contacted: 'var(--step-2)',
  'Call booked': 'var(--step-3)',
  'Proposal sent': 'var(--step-4)',
  'Paid / started': 'var(--step-5)',
  'City approval': 'var(--step-6)',
  Lost: 'var(--line-strong)',
}

export const STAGE_HINTS: Record<Stage, string> = {
  'New lead': 'Came in, nobody has been in touch yet.',
  Contacted: 'We have called, texted or emailed them.',
  'Call booked': 'A call is on the calendar. Open the lead to set the call date.',
  'Proposal sent': 'They have a price or proposal and we are waiting to hear back.',
  'Paid / started': 'They have paid and the work has started. Open the lead to log each payment.',
  'City approval': 'Plans are with the city. We stay on with the client until the city approves them. Log submittals, comments and the approval in its Progress box.',
  Lost: 'Not going ahead, or no longer replying.',
}

export const SOURCES = [
  'Meta lead ad',
  'Website',
  'SMS reply',
  'Referral',
  'Repeat client',
  'Other',
] as const
export type Source = (typeof SOURCES)[number]

export type Band = 'big' | 'small'

export interface Payment {
  date: string
  amount: number
}

export interface Lead {
  id: string
  name: string
  leadDate: string // YYYY-MM-DD
  capturedAt: string | null // when the lead was captured (ISO timestamp); null for older rows
  cameFrom?: CameFrom | null // how a website lead reached the site; null for other leads and older ones
  source: Source
  sizeText: string
  band: Band
  type: string
  location: string
  stage: Stage
  callDate: string | null
  rate: number // percent
  payments: Payment[]
  quote: number | null // the price agreed with the client
  note: string
  email: string
  phone: string
  owner: string | null // email of the team member looking after this lead
  position: number | null // order within a board column; null until someone reorders
  updatedBy: string | null
  updatedAt: string | null
}

export interface ProgressEntry {
  id: string
  leadId: string
  body: string
  author: string | null
  createdAt: string
  editedAt?: string | null
}

/** Bonus is 5% on new clients; repeat clients default to 0%. Both are editable per lead. */
export const NEW_CLIENT_RATE = 5
export const REPEAT_CLIENT_RATE = 0
export const defaultRate = (source: Source) =>
  source === 'Repeat client' ? REPEAT_CLIENT_RATE : NEW_CLIENT_RATE

/** A project is big when it is over this many square feet. */
export const BIG_OVER_SQFT = 3000

/**
 * The size a lead gave, in sq ft. A range such as "1,000-5,000" counts by its top end,
 * so it returns 5000. "More than 3,000" returns just over 3,000.
 */
export function parseSize(text: string): number | null {
  if (!text) return null
  const s = text.toLowerCase().replace(/,/g, '')
  const nums = (s.match(/\d+(\.\d+)?/g) ?? []).map(Number)
  if (!nums.length) return null
  const isK = /\bk\b|\dk/.test(s) && !/sq/.test(s)
  let v: number
  if (nums.length >= 2 && /-|to/.test(s)) v = Math.max(nums[0], nums[1])
  else {
    v = nums[0]
    if (/more than|over|above|\+|>/.test(s)) v += 1
  }
  if (isK && v < 1000) v *= 1000
  if (/sqm|m2|sq m|square met/.test(s)) v *= 10.76
  return v
}

/** The size as shown on screen. Form answers often include the unit already, so it is not added twice. */
export const sizeLabel = (text: string) => (!text ? '' : /sq|ft|feet|m2|met/i.test(text) ? text : `${text} sq ft`)

export const bandOf = (text: string): Band => {
  const v = parseSize(text)
  return v !== null && v > BIG_OVER_SQFT ? 'big' : 'small'
}

export const paidTotal = (l: Lead) =>
  l.payments.reduce((a, p) => a + (Number(p.amount) || 0), 0)
export const bonusOf = (l: Lead) => (paidTotal(l) * l.rate) / 100

/** What a client who has started still has to pay: the price quoted less what came in. */
export const owedOf = (l: Lead) => (l.quote && PAID_STAGES.includes(l.stage) ? Math.max(0, l.quote - paidTotal(l)) : 0)

/** Clients with money still to come, the most owed first. */
export const stillOwed = (leads: Lead[]) => leads.filter((l) => owedOf(l) > 0).sort((a, b) => owedOf(b) - owedOf(a))

export const ym = (d: string | null) => (d ?? '').slice(0, 7)

const pad = (n: number) => String(n).padStart(2, '0')
export const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const todayYM = () => todayStr().slice(0, 7)

export const shiftMonth = (m: string, k: number) => {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(y, mo - 1 + k, 1)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** Moving a lead to "Call booked" fills in today as the call date if there is none yet. */
export const stagePatch = (l: Lead, stage: Stage): Partial<Lead> =>
  stage === 'Call booked' && !l.callDate ? { stage, callDate: todayStr() } : { stage }

/** One-tap progress lines in the lead window. Each moves the lead forward to its stage, if it isn't there yet. */
export const QUICK_UPDATES: { label: string; body: string; stage: Stage }[] = [
  { label: 'Called, no answer', body: 'Called, no answer.', stage: 'Contacted' },
  { label: 'Left a voicemail', body: 'Left a voicemail.', stage: 'Contacted' },
  { label: 'Texted', body: 'Sent a text.', stage: 'Contacted' },
  { label: 'Emailed', body: 'Sent an email.', stage: 'Contacted' },
  { label: 'Booked a call', body: 'Booked a call.', stage: 'Call booked' },
  { label: 'Sent the price', body: 'Sent the price.', stage: 'Proposal sent' },
]

/** The change that moves a lead forward to `stage`, or null if it is already there or past it, or lost. */
export const forwardTo = (l: Lead, stage: Stage): Partial<Lead> | null =>
  l.stage !== 'Lost' && STAGES.indexOf(stage) > STAGES.indexOf(l.stage) ? stagePatch(l, stage) : null

export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })
}

export const money = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    // Whole dollars show without cents; anything else shows both digits, as in $147.50.
    minimumFractionDigits: Number.isInteger(Math.round((n || 0) * 100) / 100) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n || 0)

export function monthsWithData(leads: Lead[]): string[] {
  const s = new Set<string>()
  for (const l of leads) {
    if (l.leadDate) s.add(ym(l.leadDate))
    if (l.callDate) s.add(ym(l.callDate))
    for (const p of l.payments) if (p.date) s.add(ym(p.date))
  }
  return [...s].sort()
}

/** The month the Leads page opens on: the latest with any leads, calls or payments, but never one still to come. */
export const openingMonth = (months: string[], thisMonth: string) => months.findLast((m) => m <= thisMonth) ?? thisMonth

export interface MonthSummary {
  leads: Lead[]
  big: number
  calls: number
  clients: number
  fees: number
  bonus: number
}

export function summarize(all: Lead[], month: string): MonthSummary {
  const leads = all.filter((l) => ym(l.leadDate) === month)
  let fees = 0
  let bonus = 0
  for (const l of all)
    for (const p of l.payments)
      if (ym(p.date) === month) {
        const a = Number(p.amount) || 0
        fees += a
        bonus += (a * l.rate) / 100
      }
  const booked: Stage[] = ['Call booked', 'Proposal sent', ...PAID_STAGES]
  return {
    leads,
    big: leads.filter((l) => l.band === 'big').length,
    calls: leads.filter((l) => booked.includes(l.stage) || (l.callDate && l.stage !== 'Lost')).length,
    clients: leads.filter((l) => PAID_STAGES.includes(l.stage)).length,
    fees,
    bonus,
  }
}

/** Days of quiet before a lead is flagged, by stage. */
export const QUIET_DAYS: Partial<Record<Stage, number>> = {
  'New lead': 3,
  Contacted: 3,
  'Proposal sent': 7,
}

export interface FollowUp {
  reason: string
  /** Days since the last activity, or since the call date for a past call. */
  days: number
}

const dayNumber = (d: string) => {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, day) / 86400000)
}

const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Date of the latest progress line, stage change or edit; falls back to the day the lead came in. */
export function lastActivity(l: Lead, entries: ProgressEntry[]): string {
  let last = l.leadDate
  const consider = (iso: string | null) => {
    if (!iso) return
    const d = localDay(iso)
    if (d > last) last = d
  }
  consider(l.updatedAt)
  for (const e of entries) consider(e.createdAt)
  return last
}

const isBookingLine = (body: string) => /^discovery call booked on cal\.com/i.test(body.trim())

const plural = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** Whether a lead needs someone to get in touch, and why. Paid and lost leads never do. */
export function followUpOf(l: Lead, entries: ProgressEntry[], today = todayStr()): FollowUp | null {
  if (PAID_STAGES.includes(l.stage) || l.stage === 'Lost') return null
  const last = lastActivity(l, entries)
  const quiet = dayNumber(today) - dayNumber(last)

  if (l.stage === 'Call booked') {
    if (!l.callDate || l.callDate > today) return null
    const since = dayNumber(today) - dayNumber(l.callDate)
    // Only a note written on or after the call day clears it. The automatic Cal.com
    // booking line and plain edits do not count, since they are not about how the call went.
    const afterCall = entries.some((e) => !isBookingLine(e.body) && localDay(e.createdAt) >= l.callDate!)
    if (afterCall) return null
    return { reason: since === 0 ? 'Call is today. Log how it goes.' : `Call was ${plural(since)} ago and nothing is logged since.`, days: since }
  }

  const limit = QUIET_DAYS[l.stage]
  if (limit === undefined || quiet < limit) return null
  const reason =
    l.stage === 'New lead' ? `New lead, nobody in touch for ${plural(quiet)}.`
    : l.stage === 'Contacted' ? `No update for ${plural(quiet)}.`
    : `Proposal out, no update for ${plural(quiet)}.`
  return { reason, days: quiet }
}

/** Leads that need a follow-up, the longest waiting first. */
export function needsFollowUp(all: Lead[], entries: ProgressEntry[], today = todayStr()) {
  const byLead = new Map<string, ProgressEntry[]>()
  for (const e of entries) byLead.set(e.leadId, [...(byLead.get(e.leadId) ?? []), e])
  return all
    .map((l) => ({ lead: l, followUp: followUpOf(l, byLead.get(l.id) ?? [], today) }))
    .filter((x): x is { lead: Lead; followUp: FollowUp } => x.followUp !== null)
    .sort((a, b) => b.followUp.days - a.followUp.days)
}

/** "Here now", "Last here 2 hours ago", and so on. Anyone seen in the last 10 minutes counts as here. */
export function lastSeenLabel(iso: string, now = Date.now()): string {
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000))
  if (mins < 10) return 'Here now'
  if (mins < 60) return `Last here ${mins} minutes ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `Last here ${hours === 1 ? '1 hour' : `${hours} hours`} ago`
  const days = Math.floor(hours / 24)
  return `Last here ${days === 1 ? 'yesterday' : `${days} days ago`}`
}
