import type { Lead } from './leads'

/** A text a lead sent back, from Mailchimp's SMS inbox. */
export interface SmsReply {
  id: string
  receivedAt: string
  contactName: string
  body: string
  threadId: string | null
  leadId: string | null
  match: 'thread' | 'name' | 'ambiguous' | 'none'
  candidateIds: string[]
  isStop: boolean
  handledAt: string | null
  handledBy: string | null
}

export interface ReplyRow {
  id: string
  received_at: string
  contact_name: string
  body: string
  thread_id: string | null
  lead_id: string | null
  match: SmsReply['match']
  candidate_ids: string[]
  is_stop: boolean
  handled_at: string | null
  handled_by: string | null
}

export const fromReplyRow = (r: ReplyRow): SmsReply => ({
  id: r.id,
  receivedAt: r.received_at,
  contactName: r.contact_name,
  body: r.body,
  threadId: r.thread_id,
  leadId: r.lead_id,
  match: r.match,
  candidateIds: r.candidate_ids ?? [],
  isStop: r.is_stop,
  handledAt: r.handled_at,
  handledBy: r.handled_by,
})

/** Replies still waiting for someone, oldest first, so none sit at the bottom forgotten. */
export const waiting = (replies: SmsReply[]) => replies.filter((r) => !r.handledAt).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))

/** The leads a reply could belong to, still on the list. */
export const candidatesOf = (r: SmsReply, leads: Lead[]) => r.candidateIds.map((id) => leads.find((l) => l.id === id)).filter((l): l is Lead => !!l)

/** "Replied by text" lines go in the lead's progress log once someone places a reply by hand. */
export const replyNote = (r: SmsReply) =>
  r.isStop ? 'Texted STOP, so no more texts.' : `Replied by text: "${r.body.length > 200 ? `${r.body.slice(0, 197)}...` : r.body}"`
