import { createContext, useCallback, useContext } from 'react'
import { MARTIN, NADIF, firstName } from './requests'

/** Emails of the people who use the tracker, for assigning leads. */
export const TeamContext = createContext<string[]>([])
export const useTeam = () => useContext(TeamContext)

/** Names people gave themselves on the Profile page, by lowercase email. */
export type Names = Record<string, string>
export const NamesContext = createContext<Names>({})

/** How someone shows in the tracker: the name they chose, else the one the tracker knows them by, else their email before the @. */
export const nameOf = (email: string | null, names: Names = {}) => (email ? names[email.toLowerCase()]?.trim() || firstName(email) : '')
export function useNameOf() {
  const names = useContext(NamesContext)
  return useCallback((email: string | null) => nameOf(email, names), [names])
}
export const initialOf = (email: string | null) => (email ? email.charAt(0).toUpperCase() : '')

/** A phone number reduced to something a phone app will dial. */
export const dialable = (phone: string) => phone.replace(/[^\d+]/g, '')

export type Role = 'owner' | 'marketing'
/** Everyone on the approved list, with their role. Empty until the list can be read. */
export interface Member { email: string; role: Role | null }
export const MembersContext = createContext<Member[]>([])

/** Someone's role from the team list. Until roles are set there, the two people the tracker has always known. */
export function roleOf(email: string | null, members: Member[]): Role | null {
  if (!email) return null
  const key = email.toLowerCase()
  if (members.some((m) => m.role)) return members.find((m) => m.email === key)?.role ?? null
  return key === NADIF ? 'owner' : key === MARTIN ? 'marketing' : null
}
export function useRoleOf() {
  const members = useContext(MembersContext)
  return useCallback((email: string | null) => roleOf(email, members), [members])
}
