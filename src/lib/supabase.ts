import { createClient } from '@supabase/supabase-js'
import type { Lead, ProgressEntry } from './leads'
import type { LeadRequest } from './requests'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const configured = Boolean(url && key)
export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing')

/** Database row shape (snake_case) */
export interface LeadRow {
  id: string
  name: string
  lead_date: string
  captured_at: string | null
  source: Lead['source']
  size_text: string
  band: Lead['band']
  type: string
  location: string
  stage: Lead['stage']
  call_date: string | null
  rate: number
  payments: Lead['payments']
  note: string
  email: string
  phone: string
  owner: string | null
  position: number | null
  updated_by: string | null
  updated_at: string | null
}

export interface UpdateRow {
  id: string
  lead_id: string
  body: string
  author: string | null
  created_at: string
}

export const fromUpdateRow = (r: UpdateRow): ProgressEntry => ({
  id: r.id,
  leadId: r.lead_id,
  body: r.body,
  author: r.author,
  createdAt: r.created_at,
})

export const fromRow =(r: LeadRow): Lead => ({
  id: r.id,
  name: r.name,
  leadDate: r.lead_date,
  capturedAt: r.captured_at,
  source: r.source,
  sizeText: r.size_text,
  band: r.band,
  type: r.type,
  location: r.location,
  stage: r.stage,
  callDate: r.call_date,
  rate: Number(r.rate),
  payments: r.payments ?? [],
  note: r.note,
  email: r.email ?? '',
  phone: r.phone ?? '',
  owner: r.owner ?? null,
  position: r.position ?? null,
  updatedBy: r.updated_by,
  updatedAt: r.updated_at,
})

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
