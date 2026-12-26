import type { Lead, ProgressEntry } from './leads'

// Kept apart from supabase.ts, which starts the browser's connection, so the server functions can use it too.

/** The lead's fields people can change, and the column each is saved in. */
export const COLUMN: Record<keyof Omit<Lead, 'id' | 'updatedBy' | 'updatedAt' | 'capturedAt' | 'cameFrom'>, string> = {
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
  quote: 'quote',
  note: 'note',
  email: 'email',
  phone: 'phone',
  owner: 'owner',
  position: 'position',
}

/** Database row shape (snake_case) */
export interface LeadRow {
  id: string
  name: string
  lead_date: string
  captured_at: string | null
  came_from?: Lead['cameFrom']
  source: Lead['source']
  size_text: string
  band: Lead['band']
  type: string
  location: string
  stage: Lead['stage']
  call_date: string | null
  rate: number
  payments: Lead['payments']
  quote?: number | string | null
  note: string
  email: string
  phone: string
  owner: string | null
  position: number | null
  updated_by: string | null
  updated_at: string | null
}

export interface HistoryRow {
  id: string
  lead_id: string
  action: 'created' | 'changed' | 'deleted' | 'restored'
  changes: Record<string, unknown>
  changed_by: string | null
  changed_at: string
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

export interface UpdateRow {
  id: string
  lead_id: string
  body: string
  author: string | null
  created_at: string
  edited_at?: string | null
}

export const fromUpdateRow = (r: UpdateRow): ProgressEntry => ({
  id: r.id,
  leadId: r.lead_id,
  body: r.body,
  author: r.author,
  createdAt: r.created_at,
  editedAt: r.edited_at ?? null,
})

export const fromRow =(r: LeadRow): Lead => ({
  id: r.id,
  name: r.name,
  leadDate: r.lead_date,
  capturedAt: r.captured_at,
  cameFrom: r.came_from ?? null,
  source: r.source,
  sizeText: r.size_text,
  band: r.band,
  type: r.type,
  location: r.location,
  stage: r.stage,
  callDate: r.call_date,
  rate: Number(r.rate),
  payments: r.payments ?? [],
  quote: r.quote == null ? null : Number(r.quote),
  note: r.note,
  email: r.email ?? '',
  phone: r.phone ?? '',
  owner: r.owner ?? null,
  position: r.position ?? null,
  updatedBy: r.updated_by,
  updatedAt: r.updated_at,
})
