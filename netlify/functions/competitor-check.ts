import { changeNote, comparePage } from '../lib/competitors'
import { json, rest, type Env } from '../lib/server'

interface Row {
  id: string
  pages: string[]
  page_hashes: Record<string, string>
  page_prices: Record<string, string[]>
}

const MAX_BYTES = 2_000_000

async function read(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TS9-tracker/1.0)', Accept: 'text/html' },
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`${res.status}`)
  return (await res.text()).slice(0, MAX_BYTES)
}

const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

/** Once a week, reads each rival's watched pages and notes on its row whether any changed since last week. */
export async function checkCompetitors(env: Env, now = new Date()): Promise<Response> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(200, { skipped: 'not configured' })
  const rows = await rest<Row[]>(env, 'GET', 'competitors?select=id,pages,page_hashes,page_prices&ours=eq.false')
  let changed = 0
  let failed = 0

  for (const row of rows) {
    const pages = row.pages.filter((p) => p.startsWith('https://'))
    if (!pages.length) continue
    const hashes = { ...row.page_hashes }
    const found = { ...row.page_prices }
    const notes: string[] = []
    const failures: string[] = []
    for (const url of pages) {
      try {
        const r = comparePage(await read(url), row.page_hashes[url], row.page_prices[url])
        hashes[url] = r.hash
        found[url] = r.prices
        if (r.changed) notes.push(changeNote(url, r))
      } catch (e) {
        failures.push(`${short(url)} (${e instanceof Error && e.name !== 'TimeoutError' ? e.message : 'no answer'})`)
      }
    }
    const status = notes.length ? 'changed' : failures.length ? 'failed' : 'same'
    const note = [...notes, ...(failures.length ? [`could not load ${failures.join(', ')}`] : [])].join('; ') || null
    if (status === 'changed') changed++
    if (status === 'failed') failed++
    await rest(
      env,
      'PATCH',
      `competitors?id=eq.${row.id}`,
      {
        page_hashes: hashes,
        page_prices: found,
        page_status: status,
        page_note: note,
        checked_at: now.toISOString(),
        ...(status === 'changed' ? { page_changed_at: now.toISOString() } : {}),
      },
      'return=minimal',
    )
  }
  return json(200, { checked: rows.length, changed, failed })
}

export default async () => {
  try {
    return await checkCompetitors(process.env as Env)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Failed' })
  }
}

// Mondays at 13:00 UTC: 8am in New York in winter, 9am in summer.
export const config = { schedule: '0 13 * * 1' }
