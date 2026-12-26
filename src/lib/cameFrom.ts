import { channelOf, hostOf, type Channel } from './clarity'
import type { Lead } from './leads'

/**
 * How a website lead reached the site, as the visitor's browser noted it (assets/js/ts9-mailer.js on the website,
 * passed on by the form Worker). Only visitors who allow cookies are noted.
 */

const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content'] as const
type UtmKey = (typeof UTM_KEYS)[number]

/** Ad and email click ids a link can carry. Only the name is kept, never the value. */
const CLICKS: Record<string, { label: string; channel: Channel }> = {
  gclid: { label: 'Google ad', channel: 'Google' },
  gbraid: { label: 'Google ad', channel: 'Google' },
  wbraid: { label: 'Google ad', channel: 'Google' },
  dclid: { label: 'Google ad', channel: 'Google' },
  msclkid: { label: 'Microsoft ad', channel: 'Bing' },
  fbclid: { label: 'Facebook or Instagram link', channel: 'Facebook and Instagram' },
  ttclid: { label: 'TikTok link', channel: 'Other' },
  li_fat_id: { label: 'LinkedIn ad', channel: 'Other' },
  twclid: { label: 'X link', channel: 'Other' },
  mc_cid: { label: 'Mailchimp email', channel: 'Email' },
}

/** One arrival at the website. */
export interface Touch {
  /** The referring site's host, '' when there was none. */
  ref: string
  /** The page they landed on, without its query string. */
  page: string
  /** When, in milliseconds. */
  at: number | null
  utm?: Partial<Record<UtmKey, string>>
  click?: string
}

/** A website lead's first arrival, and its latest arrival through a link (the same as the first if there was only one). */
export interface CameFrom {
  first: Touch
  last: Touch
}

// No visit is older than the site's analytics (2023) or more than a day ahead of the clock.
const EARLIEST = Date.UTC(2023, 0, 1)
const DAY_MS = 86_400_000

const text = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '')

function cleanTouch(v: unknown, now: number): Touch | null {
  if (!v || typeof v !== 'object') return null
  const t = v as Record<string, unknown>
  const at = typeof t.at === 'number' && Number.isFinite(t.at) && t.at >= EARLIEST && t.at <= now + DAY_MS ? Math.round(t.at) : null
  const page = text(t.page, 200)
  const out: Touch = { ref: text(t.ref, 100).toLowerCase().replace(/[^a-z0-9.-]/g, ''), page: page.startsWith('/') ? page : '', at }
  if (t.utm && typeof t.utm === 'object') {
    const utm: Touch['utm'] = {}
    for (const k of UTM_KEYS) {
      const value = text((t.utm as Record<string, unknown>)[k], 100)
      if (value) utm[k] = value
    }
    if (Object.keys(utm).length) out.utm = utm
  }
  if (typeof t.click === 'string' && Object.hasOwn(CLICKS, t.click)) out.click = t.click
  return out
}

/** The note as the form sent it, with only the expected fields at sensible sizes; null when missing or malformed. */
export function cleanCameFrom(v: unknown, now = Date.now()): CameFrom | null {
  if (!v || typeof v !== 'object') return null
  const first = cleanTouch((v as Record<string, unknown>).first, now)
  const last = cleanTouch((v as Record<string, unknown>).last, now)
  return first && last ? { first, last } : null
}

/** Campaign sources people type into utm_source, as the sites they stand for. */
const SOURCE_SITES: Record<string, string> = {
  google: 'google.com',
  bing: 'bing.com',
  facebook: 'facebook.com',
  fb: 'facebook.com',
  meta: 'facebook.com',
  instagram: 'instagram.com',
  ig: 'instagram.com',
  chatgpt: 'chatgpt.com',
  openai: 'chatgpt.com',
  perplexity: 'perplexity.ai',
  gemini: 'gemini.google.com',
  copilot: 'copilot.microsoft.com',
  claude: 'claude.ai',
}

/**
 * The channel one arrival came through. Campaign tags win over the referrer, as in Google Analytics: a text or email
 * link is tagged on purpose, while the referrer only says which app or site opened it.
 */
export function channelOfTouch(t: Touch): Channel {
  const medium = (t.utm?.medium ?? '').toLowerCase()
  const source = (t.utm?.source ?? '').toLowerCase()
  if (/^(sms|text|mms)/.test(medium) || /^(sms|text)$/.test(source)) return 'Text messages'
  if (/e-?mail|newsletter/.test(medium) || t.click === 'mc_cid' || /^(mailchimp|newsletter|e-?mail)$/.test(source)) return 'Email'
  if (source) {
    const c = channelOf(SOURCE_SITES[source] ?? source)
    if (c !== 'Other' && c !== 'Local testing' && c !== 'Our own site') return c
  }
  if (t.click) return CLICKS[t.click]?.channel ?? 'Other'
  if (t.ref) {
    const c = channelOf(t.ref)
    return c === 'Our own site' ? 'Typed in or unknown' : c
  }
  return source ? 'Other' : 'Typed in or unknown'
}

/** Where a lead came from: for a website lead, the channel of its latest arrival through a link; null when nothing was noted. */
export const leadChannel = (l: Pick<Lead, 'cameFrom'>): Channel | null => (l.cameFrom ? channelOfTouch(l.cameFrom.last) : null)

/** How an arrival reads at the end of "Lead came in through the website form, …", e.g. "from Google" or "from chatgpt.com". */
export function arrivalPhrase(t: Touch): string {
  const site = t.ref ? hostOf(t.ref) : ''
  switch (channelOfTouch(t)) {
    case 'Google':
      return 'from Google'
    case 'Bing':
      return 'from Bing'
    case 'ChatGPT and other AI':
      return `from ${site || t.utm?.source || 'an AI assistant'}`
    case 'Facebook and Instagram':
      return 'from Facebook or Instagram'
    case 'Email':
      return 'from an email'
    case 'Text messages':
      return 'from a text message'
    case 'Typed in or unknown':
      return 'with no link'
    default:
      return site ? `from ${site}` : t.utm?.source ? `from ${t.utm.source}` : 'from another site'
  }
}

/** True when the lead arrived more than once, by different routes, so its first visit is worth showing too. */
export const firstDiffers = (c: CameFrom) => JSON.stringify(c.first) !== JSON.stringify(c.last)

const when = (ms: number) => {
  const d = new Date(ms)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
}

/** The facts behind an arrival, e.g. "google.com · landed on /guides/adu-permit-drawings.html · Dec 3". */
export function touchDetail(t: Touch): string {
  const parts: string[] = []
  if (t.ref) parts.push(hostOf(t.ref))
  if (t.click && CLICKS[t.click]) parts.push(CLICKS[t.click].label)
  const tags = [t.utm?.source, t.utm?.medium, t.utm?.campaign].filter(Boolean).join(' / ')
  // ChatGPT tags its links with its own name; that says nothing the site does not.
  if (tags && tags.toLowerCase() !== hostOf(t.ref).toLowerCase()) parts.push(`campaign ${tags}`)
  if (t.page) parts.push(`landed on ${t.page}`)
  if (t.at) parts.push(when(t.at))
  return parts.join(' · ')
}

export const NOT_RECORDED = 'Not recorded'

/** Website leads by the channel they came from, biggest first. Leads with no note count as Not recorded. */
export function websiteLeadsByChannel(leads: Lead[]): { label: Channel | typeof NOT_RECORDED; leads: number }[] {
  const count = new Map<Channel | typeof NOT_RECORDED, number>()
  for (const l of leads) {
    if (l.source !== 'Website') continue
    const label = leadChannel(l) ?? NOT_RECORDED
    count.set(label, (count.get(label) ?? 0) + 1)
  }
  return [...count].map(([label, n]) => ({ label, leads: n })).sort((a, b) => b.leads - a.leads)
}
