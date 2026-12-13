import { PAID_STAGES, followUpOf, paidTotal, type Lead, type ProgressEntry } from './leads'

export interface LeadRequest {
  id: string
  leadId: string
  from: string
  to: string
  body: string
  createdAt: string
  doneAt: string | null
  doneBy: string | null
}

/** The two people who use the tracker. Nadif adds payment amounts; Martin follows up on leads by default. */
export const MARTIN = 'martinwangata@gmail.com'
export const NADIF = 'ts9designs@gmail.com'
export const PEOPLE = [MARTIN, NADIF]
export const firstName = (email: string) => (email === MARTIN ? 'Martin' : email === NADIF ? 'Nadif' : email.split('@')[0])

export interface AttentionItem {
  leadId: string
  name: string
  text: string
  kind: 'request' | 'payment' | 'follow-up'
  days: number
}

const dayNum = (iso: string) => Math.floor(new Date(iso).getTime() / 86400000)

/** Whole days since an ISO timestamp. */
export const daysSince = (iso: string, now = Date.now()) => Math.max(0, Math.floor(now / 86400000) - dayNum(iso))

export const openRequests = (reqs: LeadRequest[]) => reqs.filter((r) => !r.doneAt)

/**
 * What one person has to do, most urgent first: requests sent to them, started projects with no payment
 * logged (Nadif's job), and quiet leads that are theirs. Quiet leads nobody owns go to Martin.
 */
/** What is waiting on `person`. The owner adds payment amounts; marketing looks after leads nobody was given. */
export function attentionFor(person: string, role: 'owner' | 'marketing' | null, leads: Lead[], updates: ProgressEntry[], reqs: LeadRequest[], now = Date.now()): AttentionItem[] {
  const byId = new Map(leads.map((l) => [l.id, l]))
  const items: AttentionItem[] = []
  for (const r of openRequests(reqs)) {
    const l = byId.get(r.leadId)
    if (l && r.to === person) items.push({ leadId: l.id, name: l.name, text: `${firstName(r.from)} asks: ${r.body}`, kind: 'request', days: daysSince(r.createdAt, now) })
  }
  for (const l of leads) {
    if (PAID_STAGES.includes(l.stage) && paidTotal(l) === 0 && role === 'owner')
      items.push({ leadId: l.id, name: l.name, text: 'Started, add the payment amount', kind: 'payment', days: 0 })
  }
  for (const l of leads) {
    const mine = l.owner ? l.owner === person : role === 'marketing'
    if (!mine) continue
    const f = followUpOf(l, updates.filter((u) => u.leadId === l.id), new Date(now).toLocaleDateString('en-CA'))
    if (f) items.push({ leadId: l.id, name: l.name, text: f.reason, kind: 'follow-up', days: f.days })
  }
  const rank = { request: 0, payment: 1, 'follow-up': 2 }
  return items.sort((a, b) => rank[a.kind] - rank[b.kind] || b.days - a.days)
}
