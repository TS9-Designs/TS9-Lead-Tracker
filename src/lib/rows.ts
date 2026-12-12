import type { Lead, ProgressEntry } from './leads'

// Kept apart from supabase.ts, which starts the browser's connection, so the server functions can use it too.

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
