import { createHash } from 'node:crypto'
import { clip, isStop, json, matchReply, rest, safeEqual, threadIdFrom, type Env, type LeadStub } from '../lib/server'

/**
 * Called for each Mailchimp "new text message" alert that is forwarded here. Saves the reply to the
 * Replies queue, works out which lead it belongs to, and notes it in that lead's progress.
 * Accepts only the fields below, and only with the intake secret.
 */
export async function handleSmsReply(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!env.INTAKE_SECRET || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(500, { error: 'Not configured' })
  if (!safeEqual(req.headers.get('x-intake-secret') ?? '', env.INTAKE_SECRET)) return json(401, { error: 'Bad secret' })

  let b: Record<string, unknown>
  try {
    b = (await req.json()) as Record<string, unknown>
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }

  const name = clip(b.name, 120)
  const body = clip(b.body, 1000)
  if (!body) return json(400, { error: 'body is required' })

  const link = clip(b.link, 2000)
  const threadId = threadIdFrom(link) ?? (/^[0-9a-f]{32}$/i.test(clip(b.threadId, 40)) ? clip(b.threadId, 40).toLowerCase() : null)
  const at = new Date(clip(b.receivedAt, 40))
  const receivedAt = Number.isNaN(at.getTime()) ? new Date() : at
  // The same alert forwarded twice is one reply.
  const dedupeKey = createHash('sha256')
    .update([threadId ?? '', name.toLowerCase(), body, receivedAt.toISOString().slice(0, 16)].join('|'))
    .digest('hex')

  const seen = await rest<{ id: string }[]>(env, 'GET', `sms_replies?select=id&dedupe_key=eq.${dedupeKey}`)
  if (seen.length) return json(200, { duplicate: true })

  let threadLeadId: string | null = null
  if (threadId) {
    const prior = await rest<{ lead_id: string | null }[]>(
      env,
      'GET',
      `sms_replies?select=lead_id&thread_id=eq.${threadId}&lead_id=not.is.null&order=received_at.desc&limit=1`,
    )
    threadLeadId = prior[0]?.lead_id ?? null
  }

  const leads = await rest<LeadStub[]>(env, 'GET', 'leads?select=id,name,stage,call_date,lead_date')
  const { match, lead, candidates } = matchReply(leads, name, threadLeadId)
  const stop = isStop(body)

  const inserted = await rest<{ id: string }[]>(
    env,
    'POST',
    'sms_replies?on_conflict=dedupe_key',
    {
      received_at: receivedAt.toISOString(),
      contact_name: name,
      body,
      thread_id: threadId,
      lead_id: lead?.id ?? null,
      match,
      candidate_ids: candidates.map((c) => c.id),
      is_stop: stop,
      dedupe_key: dedupeKey,
    },
    'resolution=ignore-duplicates,return=representation',
  )
  if (!inserted.length) return json(200, { duplicate: true })

  if (lead) {
    const note = stop ? 'Texted STOP, so no more texts.' : `Replied by text: "${body.length > 200 ? `${body.slice(0, 197)}...` : body}"`
    await rest(env, 'POST', 'lead_updates', { lead_id: lead.id, body: note, author: 'Mailchimp' })
  }
  return json(200, { added: true, id: inserted[0].id, match })
}

export default async (req: Request) => {
  try {
    return await handleSmsReply(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

export const config = { path: '/api/sms-reply' }
