import { createClient } from '@supabase/supabase-js'
import type { Lead } from './leads'
import type { LeadRequest } from './requests'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)
export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing')

export { fromRow, fromUpdateRow, type LeadRow, type UpdateRow } from './rows'

const COLUMN: Record<keyof Omit<Lead, 'id' | 'updatedBy' | 'updatedAt' | 'capturedAt'>, string> = {
  name: 'name',
  leadDate: 'lead_date',
  source: 'source',
  sizeText: 'size_text',
  band: 'band',
  type: 'type',
  location: 'location',
  stage: 'stage',
  callDate: 'call_date',
  rate: 'rate',
  payments: 'payments',
  note: 'note',
  email: 'email',
  phone: 'phone',
  owner: 'owner',
  position: 'position',
}

export const toRow = (patch: Partial<Lead>): Record<string, unknown> => {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(patch)) {
    const col = COLUMN[k as keyof typeof COLUMN]
    if (col) out[col] = v === '' && col.endsWith('_date') ? null : v
  }
  return out
}

export interface RequestRow {
  id: string
  lead_id: string
  from_email: string
  to_email: string
  body: string
  created_at: string
  done_at: string | null
  done_by: string | null
}

export const fromRequestRow = (r: RequestRow): LeadRequest => ({
  id: r.id,
  leadId: r.lead_id,
  from: r.from_email,
  to: r.to_email,
  body: r.body,
  createdAt: r.created_at,
  doneAt: r.done_at,
  doneBy: r.done_by,
})
