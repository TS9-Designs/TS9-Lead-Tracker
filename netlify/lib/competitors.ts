import { createHash } from 'node:crypto'

/** A page's readable words: scripts, styles and tags dropped, entities for spaces and dollars decoded, spacing squeezed. */
export function pageText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&#36;|&dollar;/gi, '$')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Dollar amounts on a page, each once, in the order they first appear. */
export function prices(text: string): string[] {
  const seen = new Set<string>()
  for (const m of text.matchAll(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?/g)) seen.add(`$${m[1]}`)
  return [...seen]
}

export const hashOf = (text: string) => createHash('sha256').update(text).digest('hex')

export interface PageResult {
  hash: string
  prices: string[]
  /** null on the first read of a page: nothing to compare with yet. */
  changed: boolean | null
  /** Prices that appeared or went away since the last read. */
  added: string[]
  removed: string[]
}

/** Compares a page's words with what the last weekly check saved. */
export function comparePage(html: string, lastHash: string | undefined, lastPrices: string[] | undefined): PageResult {
  const text = pageText(html)
  const hash = hashOf(text)
  const now = prices(text)
  if (!lastHash) return { hash, prices: now, changed: null, added: [], removed: [] }
  const before = new Set(lastPrices ?? [])
  const after = new Set(now)
  return {
    hash,
    prices: now,
    changed: hash !== lastHash,
    added: now.filter((p) => !before.has(p)),
    removed: (lastPrices ?? []).filter((p) => !after.has(p)),
  }
}

/** A short note for the table: which page changed and which prices came or went. */
export function changeNote(url: string, r: PageResult): string {
  const page = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
  const parts = [`${page} changed`]
  if (r.added.length) parts.push(`new prices ${r.added.slice(0, 4).join(', ')}`)
  if (r.removed.length) parts.push(`gone ${r.removed.slice(0, 4).join(', ')}`)
  return parts.join('; ')
}
