import { etDate, json, teamMember, type Env } from '../lib/server'
import type { AdPeriod, MetaAdsSummary } from '../../src/lib/metaAds'

const API = 'https://graph.facebook.com/v27.0'
const ACCOUNT = '1338333016882673'

interface InsightsReply {
  data: { spend?: string; reach?: string; actions?: { action_type: string; value: string }[] }[]
}

function period(reply: InsightsReply): AdPeriod {
  const row = reply.data[0] // no row means nothing ran in that period
  const action = (type: string) => row?.actions?.find((a) => a.action_type === type)?.value
  // "lead" covers instant forms and website leads together; the grouped form count is the fallback.
  return {
    spend: Number(row?.spend ?? 0),
    reach: Number(row?.reach ?? 0),
    leads: Number(action('lead') ?? action('onsite_conversion.lead_grouped') ?? 0),
  }
}

/** The 1st of last month up to the same day of the month as `today` (YYYY-MM-DD), or its last day if shorter. */
export function sameDaysLastMonth(today: string) {
  const [y, m, d] = today.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m - 1, 0)) // day 0 is the end of the month before
  const month = lastDay.toISOString().slice(0, 8)
  const until = String(Math.min(d, lastDay.getUTCDate())).padStart(2, '0')
  return { since: `${month}01`, until: `${month}${until}` }
}

/** The last 7 full days before `today` (YYYY-MM-DD), and the 7 days before those. */
export function lastTwoWeeks(today: string) {
  const day = (n: number) => {
    const d = new Date(`${today}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() - n)
    return d.toISOString().slice(0, 10)
  }
  return { week: { since: day(7), until: day(1) }, before: { since: day(14), until: day(8) } }
}

/** Ad spend and lead counts from Meta: this month, the last two weeks and all time. Read only. */
export async function readMetaAds(env: Env): Promise<MetaAdsSummary> {
  const token = env.META_ACCESS_TOKEN?.trim()
  if (!token) return { configured: false }
  const account = (env.META_AD_ACCOUNT_ID || ACCOUNT).replace(/\D/g, '')

  const get = async (when: string) => {
    const res = await fetch(`${API}/act_${account}/insights?fields=spend,reach,actions&${when}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) throw new Error(`Meta insights failed (${res.status}): ${(await res.text()).slice(0, 300)}`)
    return period((await res.json()) as InsightsReply)
  }

  const today = etDate(new Date())
  const range = (r: { since: string; until: string }) => `time_range=${encodeURIComponent(JSON.stringify(r))}`
  const weeks = lastTwoWeeks(today)
  const [month, previous, allTime, week, lastWeek] = await Promise.all([
    get('date_preset=this_month'),
    get(range(sameDaysLastMonth(today))),
    get('date_preset=maximum'),
    get(range(weeks.week)),
    get(range(weeks.before)),
  ])
  return { configured: true, month, previous, allTime, week, lastWeek }
}

/** The dashboard's Meta ads figures, for signed-in team members. */
export async function handleMetaAds(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'GET') return json(405, { error: 'GET only' })
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(500, { error: 'Not configured' })
  if (!(await teamMember(req, env))) return json(401, { error: 'Sign in first' })
  return json(200, await readMetaAds(env))
}

export default async (req: Request) => {
  try {
    return await handleMetaAds(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(502, { error: 'Meta did not answer' })
  }
}

export const config = { path: '/api/meta-ads-summary' }
