import { createContext, useCallback, useContext } from 'react'
import { firstName } from './requests'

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
