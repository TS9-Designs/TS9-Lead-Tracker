import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkCompetitors } from '../functions/competitor-check'
import { changeNote, comparePage, hashOf, pageText, prices } from '../lib/competitors'
import { changedFacts, checkLine, recentChange, type CompetitorChange, type Facts } from '../../src/lib/competitors'

describe('reading a page', () => {
  it('keeps the words and drops scripts, styles and tags', () => {
    expect(pageText('<style>p{}</style><p>From&nbsp;<b>$599</b></p><script>var x="$1"</script>')).toBe('From $599')
  })
  it('finds each dollar amount once', () => {
    expect(prices('MEP from $599, sets $1,800 or $ 900. Again $599 and $49.99')).toEqual(['$599', '$1,800', '$900', '$49'])
  })
})

describe('comparing with last week', () => {
  const page = (p: string) => `<main>Fixed fee from ${p}</main>`
  it('records the first read without calling it a change', () => {
    const r = comparePage(page('$599'), undefined, undefined)
    expect(r.changed).toBeNull()
    expect(r.prices).toEqual(['$599'])
  })
  it('sees no change when the words are the same', () => {
    const first = comparePage(page('$599'), undefined, undefined)
    expect(comparePage(page('$599'), first.hash, first.prices).changed).toBe(false)
  })
  it('names prices that came and went', () => {
    const first = comparePage(page('$599'), undefined, undefined)
    const r = comparePage(page('$649'), first.hash, first.prices)
    expect(r).toMatchObject({ changed: true, added: ['$649'], removed: ['$599'] })
    expect(changeNote('https://www.example.com/mep/', r)).toBe('example.com/mep changed; new prices $649; gone $599')
  })
})

describe('facts on the page', () => {
  const facts: Facts = { mep: '$599', full_set: '', turnaround: '48 to 72 hours', coverage: '50 states', quote: 'Form' }
  it('lists only the facts an edit changed', () => {
    expect(changedFacts(facts, { ...facts, mep: ' $649 ', quote: 'Form ' })).toEqual([{ field: 'mep', oldValue: '$599', newValue: '$649' }])
  })
  it('shows the latest change from the past week only', () => {
    const now = Date.parse('2026-12-30T12:00:00Z')
    const c = (id: string, at: string, v: string): CompetitorChange => ({ id, competitorId: 'A', field: 'mep', oldValue: 'x', newValue: v, changedAt: at, changedBy: null })
    const list = [c('1', '2026-12-20T12:00:00Z', 'old'), c('2', '2026-12-28T12:00:00Z', 'mid'), c('3', '2026-12-29T12:00:00Z', 'new')]
    expect(recentChange(list, 'A', 'mep', now)?.newValue).toBe('new')
    expect(recentChange([list[0]], 'A', 'mep', now)).toBeNull()
    expect(recentChange(list, 'B', 'mep', now)).toBeNull()
  })
  it('says what the weekly check found', () => {
    const day = () => 'Dec 30'
    const base = { ours: false, pages: ['https://a.com'], pageStatus: null, pageNote: null, checkedAt: null }
    expect(checkLine({ ...base, ours: true }, day)).toBe('Our own site')
    expect(checkLine({ ...base, pages: [] }, day)).toBe('Not checked automatically')
    expect(checkLine(base, day)).toBe('Not checked yet')
    expect(checkLine({ ...base, checkedAt: 'x', pageStatus: 'same' }, day)).toBe('No change Dec 30')
    expect(checkLine({ ...base, checkedAt: 'x', pageStatus: 'changed', pageNote: 'a.com changed' }, day)).toBe('Site changed Dec 30: a.com changed')
  })
})

describe('the weekly check', () => {
  const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test' }
  let patches: { url: string; body: Record<string, unknown> }[]
  let pages: Record<string, { status: number; body: string }>
  let rows: unknown[]

  beforeEach(() => {
    patches = []
    pages = {}
    rows = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      if (url.includes('/rest/v1/competitors?select')) return new Response(JSON.stringify(rows), { status: 200 })
      if (url.includes('/rest/v1/competitors?id=eq.')) {
        patches.push({ url, body: JSON.parse(init.body as string) })
        return new Response(null, { status: 204 })
      }
      const p = pages[url]
      return new Response(p?.body ?? '', { status: p?.status ?? 404 })
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('marks a changed page and keeps last week\'s reading of a page that failed', async () => {
    const old = pageText('<p>From $599</p>')
    rows = [
      { id: 'A', pages: ['https://a.com/'], page_hashes: { 'https://a.com/': hashOf(old) }, page_prices: { 'https://a.com/': ['$599'] } },
      { id: 'B', pages: ['https://b.com/'], page_hashes: { 'https://b.com/': 'h' }, page_prices: { 'https://b.com/': ['$1'] } },
      { id: 'C', pages: [], page_hashes: {}, page_prices: {} },
    ]
    pages['https://a.com/'] = { status: 200, body: '<p>From $649</p>' }
    pages['https://b.com/'] = { status: 403, body: '' }
    const res = await checkCompetitors(env, new Date('2026-12-28T13:00:00Z'))
    expect(await res.json()).toEqual({ checked: 3, changed: 1, failed: 1 })
    expect(patches).toHaveLength(2)
    expect(patches[0].body).toMatchObject({ page_status: 'changed', page_note: 'a.com changed; new prices $649; gone $599', page_changed_at: '2026-12-28T13:00:00.000Z' })
    expect(patches[1].body).toMatchObject({ page_status: 'failed', page_note: 'could not load b.com (403)', page_hashes: { 'https://b.com/': 'h' } })
    expect(patches[1].body).not.toHaveProperty('page_changed_at')
  })

  it('does nothing without its settings', async () => {
    expect(await (await checkCompetitors({})).json()).toEqual({ skipped: 'not configured' })
  })
})
