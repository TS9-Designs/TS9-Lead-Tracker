export const STAGES = [
  'New lead',
  'Contacted',
  'Call booked',
  'Proposal sent',
  'Paid / started',
  'Lost',
] as const
export type Stage = (typeof STAGES)[number]

export const STAGE_HINTS: Record<Stage, string> = {
  'New lead': 'Came in, nobody has been in touch yet.',
  Contacted: 'We have called, texted or emailed them.',
  'Call booked': 'A call is on the calendar. Put the date in the Call column.',
  'Proposal sent': 'They have a price or proposal and we are waiting to hear back.',
  'Paid / started': 'They have paid and the work has started. Log each payment under Details.',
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
  source: Source
  sizeText: string
  band: Band
  type: string
  location: string
  stage: Stage
  callDate: string | null
  rate: number // percent
  payments: Payment[]
  note: string
  updatedBy: string | null
  updatedAt: string | null
}

export interface ProgressEntry {
  id: string
  leadId: string
  body: string
  author: string | null
  createdAt: string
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

export const bandOf = (text: string): Band => {
  const v = parseSize(text)
  return v !== null && v > BIG_OVER_SQFT ? 'big' : 'small'
}

export const paidTotal = (l: Lead) =>
  l.payments.reduce((a, p) => a + (Number(p.amount) || 0), 0)
export const bonusOf = (l: Lead) => (paidTotal(l) * l.rate) / 100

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

export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' })
}

export const money = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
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
  const booked: Stage[] = ['Call booked', 'Proposal sent', 'Paid / started']
  return {
    leads,
    big: leads.filter((l) => l.band === 'big').length,
    calls: leads.filter((l) => booked.includes(l.stage) || (l.callDate && l.stage !== 'Lost')).length,
    clients: leads.filter((l) => l.stage === 'Paid / started').length,
    fees,
    bonus,
  }
}
