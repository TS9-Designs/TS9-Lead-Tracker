import { createContext, useContext } from 'react'

/** Emails of the people who use the tracker, for assigning leads. */
export const TeamContext = createContext<string[]>([])
export const useTeam = () => useContext(TeamContext)

export const nameOf = (email: string | null) => (email ? email.split('@')[0] : '')
export const initialOf = (email: string | null) => (email ? email.charAt(0).toUpperCase() : '')

/** A phone number reduced to something a phone app will dial. */
export const dialable = (phone: string) => phone.replace(/[^\d+]/g, '')
