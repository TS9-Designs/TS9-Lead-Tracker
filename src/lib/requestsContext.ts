import { createContext, useContext } from 'react'
import type { LeadRequest } from './requests'

export interface RequestsApi {
  requests: LeadRequest[]
  me: string | null
  ask: (leadId: string, to: string, body: string) => Promise<void>
  resolve: (id: string, done: boolean) => void
}

export const RequestsContext = createContext<RequestsApi>({ requests: [], me: null, ask: async () => {}, resolve: () => {} })
export const useRequests = () => useContext(RequestsContext)
