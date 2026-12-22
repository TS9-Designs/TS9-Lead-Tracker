import type { Lead, ProgressEntry } from '../../src/lib/leads'
import type { Member } from './nudges'

export interface Call {
  lead: Lead
  /** "10:30 am", from the Cal.com booking, or null if the call was set by hand. */
  time: string | null
  /** What they wrote when booking on Cal.com. */
  theirNote: string | null
  /** The newest update that is not the booking itself. */
  latest: ProgressEntry | null
  to: Member
}

const BOOKED = /^Call (?:booked on Cal\.com for|moved on Cal\.com to) (.+?) ET\.(?: Their note: "(.*)")?$/s

/** Who takes the call: the person looking after the lead, else the owner. */
export function takerOf(lead: Lead, team: Member[]): Member | null {
  const onTeam = lead.owner ? team.find((m) => m.email.toLowerCase() === lead.owner!.toLowerCase()) : undefined
  return onTeam ?? team.find((m) => m.role === 'owner') ?? null
}

const minutes = (time: string | null) => {
  const m = time?.match(/^(\d{1,2}):(\d{2}) ([ap])m$/)
  return m ? ((Number(m[1]) % 12) + (m[3] === 'p' ? 12 : 0)) * 60 + Number(m[2]) : Infinity
}

/**
 * The calls booked for today, earliest first. `today` is YYYY-MM-DD in New York and `day` the same day as
 * Cal.com updates write it, e.g. "Tue 22 Dec", to find the time of the call among the lead's updates.
 */
export function todaysCalls(leads: Lead[], updates: ProgressEntry[], team: Member[], today: string, day: string): Call[] {
  const out: Call[] = []
  for (const lead of leads) {
    if (lead.callDate !== today || lead.stage === 'Lost') continue
    const to = takerOf(lead, team)
    if (!to) continue
    const entries = updates.filter((u) => u.leadId === lead.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    let time: string | null = null
    let theirNote: string | null = null
    for (const u of entries) {
      const m = u.body.match(BOOKED)
      if (!m) continue
      // Only the newest booking counts, and only if it is for today: an older one may be for a moved call.
      if (m[1].startsWith(`${day}, `)) {
        time = m[1].slice(day.length + 2)
        theirNote = m[2]?.trim() || null
      }
      break
    }
    out.push({ lead, time, theirNote, latest: entries.find((u) => !BOOKED.test(u.body)) ?? null, to })
  }
  return out.sort((a, b) => minutes(a.time) - minutes(b.time) || a.lead.name.localeCompare(b.lead.name))
}
