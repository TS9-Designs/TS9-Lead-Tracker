import { json, teamMember, type Env } from '../lib/server'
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

/** Reads ad spend and lead counts from Meta. Read only. */
export async function handleMetaAds(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'GET') return json(405, { error: 'GET only' })
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(500, { error: 'Not configured' })
  if (!(await teamMember(req, env))) return json(401, { error: 'Sign in first' })

  const token = env.META_ACCESS_TOKEN?.trim()
  if (!token) return json(200, { configured: false })
  const account = (env.META_AD_ACCOUNT_ID || ACCOUNT).replace(/\D/g, '')

  const get = async (preset: 'this_month' | 'maximum') => {
    const res = await fetch(`${API}/act_${account}/insights?fields=spend,reach,actions&date_preset=${preset}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!res.ok) throw new Error(`Meta insights failed (${res.status}): ${(await res.text()).slice(0, 300)}`)
    return period((await res.json()) as InsightsReply)
  }

  const [month, allTime] = await Promise.all([get('this_month'), get('maximum')])
  const summary: MetaAdsSummary = { configured: true, month, allTime }
  return json(200, summary)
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
