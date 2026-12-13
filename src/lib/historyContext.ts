import { createContext, useContext } from 'react'
import type { Deleted, HistoryEntry } from './history'

export interface HistoryApi {
  history: HistoryEntry[]
  undo: (entry: HistoryEntry) => Promise<void>
  restore: (deleted: Deleted) => Promise<void>
}

export const HistoryContext = createContext<HistoryApi>({ history: [], undo: async () => {}, restore: async () => {} })
export const useHistory = () => useContext(HistoryContext)
