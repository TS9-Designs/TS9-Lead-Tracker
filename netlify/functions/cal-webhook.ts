import { clip, etDate, etLabel, hmacHex, json, matchLead, rest, safeEqual, type Env, type LeadStub } from '../lib/server'

interface CalPayload {
  triggerEvent?: string
  payload?: {
    startTime?: string
    attendees?: { name?: string; email?: string; phoneNumber?: string }[]
    additionalNotes?: string
  }
}

async function addProgress(env: Env, leadId: string, body: string) {
  const existing = await rest<{ id: string }[]>(
    env,
    'GET',
    `lead_updates?select=id&lead_id=eq.${leadId}&body=eq.${encodeURIComponent(body)}`,
  )
  if (!existing.length) await rest(env, 'POST', 'lead_updates', { lead_id: leadId, body, author: 'Cal.com' })
}

/** Called by Cal.com when a booking is created, rescheduled or cancelled. */
export async function handleCal(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!env.CAL_WEBHOOK_SECRET || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(500, { error: 'Not configured' })

  const raw = await req.text()
  const sig = req.headers.get('x-cal-signature-256') ?? ''
  if (!safeEqual(sig, hmacHex(env.CAL_WEBHOOK_SECRET, raw))) return json(401, { error: 'Bad signature' })

  let event: CalPayload
  try {
    event = JSON.parse(raw) as CalPayload
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }

  const kind = event.triggerEvent
  if (kind === 'PING') return json(200, { ok: true })
  if (kind !== 'BOOKING_CREATED' && kind !== 'BOOKING_RESCHEDULED' && kind !== 'BOOKING_CANCELLED')
    return json(200, { ignored: kind ?? 'unknown' })

  const name = clip(event.payload?.attendees?.[0]?.name, 120)
  const start = event.payload?.startTime ? new Date(event.payload.startTime) : null
  if (!name || !start || Number.isNaN(start.getTime())) return json(400, { error: 'Missing attendee or start time' })

  const email = clip(event.payload?.attendees?.[0]?.email, 200).toLowerCase()
  const phone = clip(event.payload?.attendees?.[0]?.phoneNumber, 40)
  const callDate = etDate(start)
  const when = etLabel(start)
  const theirNote = clip(event.payload?.additionalNotes, 300)
  const noteText = theirNote ? ` Their note: "${theirNote}"` : ''

  const leads = await rest<LeadStub[]>(env, 'GET', 'leads?select=id,name,stage,call_date,lead_date,email,phone')
  const lead = matchLead(leads, name)
  const stamp = { updated_by: 'Cal.com', updated_at: new Date().toISOString() }

  if (kind === 'BOOKING_CANCELLED') {
    if (!lead) return json(200, { unmatched: name })
    const wasThisCall = lead.call_date === callDate
    await rest(env, 'PATCH', `leads?id=eq.${lead.id}`, {
      ...(wasThisCall ? { call_date: null, ...(lead.stage === 'Call booked' ? { stage: 'Contacted' } : {}) } : {}),
      ...stamp,
    })
    await addProgress(env, lead.id, `Call on ${when} was cancelled on Cal.com.`)
    return json(200, { cancelled: lead.id })
  }

  const verb = kind === 'BOOKING_RESCHEDULED' ? 'Call moved on Cal.com to' : 'Call booked on Cal.com for'
  const line = `${verb} ${when}.${noteText}`

  if (!lead) {
    const created = await rest<{ id: string }[]>(env, 'POST', 'leads', {
      name,
      lead_date: etDate(new Date()),
      source: 'Other',
      band: 'small',
      stage: 'Call booked',
      call_date: callDate,
      rate: 5,
      payments: [],
      email,
      phone,
      note: 'Booked through Cal.com and not found in the tracker, so this lead was added automatically.',
      updated_by: 'Cal.com',
    })
    await addProgress(env, created[0].id, line)
    return json(200, { created: created[0].id })
  }

  const advance = lead.stage === 'New lead' || lead.stage === 'Contacted'
  await rest(env, 'PATCH', `leads?id=eq.${lead.id}`, { call_date: callDate, ...(advance ? { stage: 'Call booked' } : {}), ...(email && !lead.email ? { email } : {}), ...(phone && !lead.phone ? { phone } : {}), ...stamp })
  await addProgress(env, lead.id, line)
  return json(200, { updated: lead.id })
}

export default async (req: Request) => {
  try {
    return await handleCal(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

export const config = { path: '/api/cal-webhook' }
