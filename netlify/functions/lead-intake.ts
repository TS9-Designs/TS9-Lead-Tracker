import { arrivalPhrase, cleanCameFrom } from '../../src/lib/cameFrom'
import { bandOf, defaultRate } from '../../src/lib/leads'
import { clip, etDate, json, rest, safeEqual, type Env } from '../lib/server'

interface InsertedLead {
  id: string
}

/**
 * Called by Make for each new Meta lead, and by the website's form Worker for each contact or
 * estimate request. Each has its own secret, and the secret decides the lead's source. Accepts only
 * the fields below. The phone and email are kept so the team can reach a lead without opening Mailchimp.
 * A website lead can also carry cameFrom, the browser's note of how the visitor reached the site.
 */
export async function handleIntake(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!(env.INTAKE_SECRET || env.WEBSITE_INTAKE_SECRET) || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(500, { error: 'Not configured' })
  const given = req.headers.get('x-intake-secret') ?? ''
  const matches = (secret?: string) => !!secret && safeEqual(given, secret)
  const fromWebsite = matches(env.WEBSITE_INTAKE_SECRET)
  if (!fromWebsite && !matches(env.INTAKE_SECRET)) return json(401, { error: 'Bad secret' })

  let b: Record<string, unknown>
  try {
    b = (await req.json()) as Record<string, unknown>
  } catch {
    return json(400, { error: 'Invalid JSON' })
  }

  const externalId = clip(b.externalId, 100)
  const name = clip(b.name, 120)
  if (!externalId || !name) return json(400, { error: 'externalId and name are required' })

  const size = clip(b.size, 80)
  const rawStart = Array.isArray(b.start) ? b.start.join(', ') : b.start
  const start = clip(rawStart, 80).replace(/_/g, ' ').trim()
  const scope = clip(b.scope, 300)
  const rawDate = clip(b.leadDate, 40)
  const stamp = /^\d{4}-\d{2}-\d{2}T/.test(rawDate) ? new Date(rawDate) : null
  const leadDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : stamp && !Number.isNaN(stamp.getTime())
      ? etDate(stamp)
      : etDate(new Date())
  const source = fromWebsite ? 'Website' : 'Meta lead ad'
  const author = fromWebsite ? 'Website form' : 'Meta lead form'
  const note = [start && `Start: ${start}.`, scope && `Asked for: ${scope}.`].filter(Boolean).join(' ')
  const cameFrom = fromWebsite ? cleanCameFrom(b.cameFrom) : null

  const row = {
    name,
    lead_date: leadDate,
    source,
    size_text: size,
    band: bandOf(size),
    type: clip(b.type, 120),
    location: clip(b.location, 120),
    stage: 'New lead',
    rate: defaultRate(source),
    payments: [],
    note,
    email: clip(b.email, 200).toLowerCase(),
    phone: clip(b.phone, 40),
    external_id: externalId,
    updated_by: author,
  }
  const insert = (body: object) => rest<InsertedLead[]>(env, 'POST', 'leads?on_conflict=external_id', body, 'resolution=ignore-duplicates,return=representation')
  let inserted: InsertedLead[]
  try {
    inserted = await insert(cameFrom ? { ...row, came_from: cameFrom } : row)
  } catch (e) {
    // Until supabase/migrations/032_came_from.sql has run, keep the lead without its note.
    if (!cameFrom || !String(e).includes('came_from')) throw e
    console.error('Lead saved without came_from: run supabase/migrations/032_came_from.sql.', e)
    inserted = await insert(row)
  }

  if (!inserted.length) return json(200, { duplicate: true })
  const how = fromWebsite ? `website form${cameFrom ? `, ${arrivalPhrase(cameFrom.last)}` : ''}` : 'Meta lead form'
  await rest(env, 'POST', 'lead_updates', { lead_id: inserted[0].id, body: `Lead came in through the ${how}.`, author })
  return json(200, { added: true, id: inserted[0].id })
}

export default async (req: Request) => {
  try {
    return await handleIntake(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

export const config = { path: '/api/lead-intake' }
