import { followUpOf, lastActivity, type Lead, type ProgressEntry } from '../../src/lib/leads'

/** Days of quiet after a proposal for the first nudge, and the last. */
export const FIRST = 7
export const LAST = 14

export interface HistoryRow {
  lead_id: string
  changed_by: string | null
  changes: { stage?: { from?: string | null; to?: string | null } } | null
}

export interface Member {
  email: string
  name?: string | null
  role?: 'owner' | 'marketing' | null
}

export interface Nudge {
  lead: Lead
  /** 1 at a week of quiet, 2 at two weeks. There is no third. */
  step: 1 | 2
  days: number
  /** The day the quiet started: a new update starts a new stretch, with its own nudges. */
  quietSince: string
  to: Member
}

/** Who sent the proposal: whoever moved the lead to "Proposal sent" last, else the person looking after it, else the owner. */
export function senderOf(lead: Lead, history: HistoryRow[], team: Member[]): Member | null {
  const onTeam = (email: string | null | undefined) => (email ? team.find((m) => m.email.toLowerCase() === email.toLowerCase()) : undefined)
  // History comes newest first.
  const moved = history.find((h) => h.lead_id === lead.id && h.changes?.stage?.to === 'Proposal sent')
  return onTeam(moved?.changed_by) ?? onTeam(lead.owner) ?? team.find((m) => m.role === 'owner') ?? null
}

/** Proposals quiet for a week or two that are due a nudge today. `today` is YYYY-MM-DD in New York. */
export function dueNudges(leads: Lead[], updates: ProgressEntry[], history: HistoryRow[], team: Member[], today: string): Nudge[] {
  const out: Nudge[] = []
  for (const lead of leads) {
    if (lead.stage !== 'Proposal sent') continue
    const entries = updates.filter((u) => u.leadId === lead.id)
    const f = followUpOf(lead, entries, today)
    if (!f || f.days < FIRST) continue
    const to = senderOf(lead, history, team)
    if (!to) continue
    out.push({ lead, step: f.days >= LAST ? 2 : 1, days: f.days, quietSince: lastActivity(lead, entries), to })
  }
  return out.sort((a, b) => b.days - a.days)
}
