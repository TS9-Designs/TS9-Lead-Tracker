import type { Lead } from './leads'

/** Leads matching a name, email, town, project type or any part of a phone number. */
export function searchLeads(leads: Lead[], query: string): Lead[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  // Only treat it as a phone number when there are no letters in it.
  const digits = /^[\d\s()+.-]+$/.test(q) ? q.replace(/\D/g, '') : ''
  return leads.filter(
    (l) =>
      [l.name, l.email, l.location, l.type].some((v) => v.toLowerCase().includes(q)) ||
      (digits.length >= 3 && l.phone.replace(/\D/g, '').includes(digits)),
  )
}
