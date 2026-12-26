/** Reads the CSV that Microsoft Clarity's dashboard exports, and works out what the team wants from it. */

export interface Counted {
  label: string
  sessions: number
}

export interface ClaritySnapshot {
  rangeStart: string
  rangeEnd: string
  sessions: number
  botSessions: number
  pagesPerSession: number
  scrollDepth: number
  activeSeconds: number
  totalSeconds: number
  uniqueUsers: number
  newUserSessions: number
  returningSessions: number
  /** Sessions by country, from the list of users Clarity exports (it lists the busiest only). */
  countries: Counted[]
  rageClicks: number
  deadClicks: number
  excessiveScrolling: number
  quickBacks: number
  browsers: Counted[]
  topPages: Counted[]
  events: Counted[]
  referrers: Counted[]
  jsErrors: Counted[]
  performance: { score: number; lcpSeconds: number; inpMs: number; cls: number }
}

/** One line of CSV into cells, with quoted cells that may hold commas and doubled quotes. */
export function splitLine(line: string): string[] {
  const cells: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      cells.push(cur)
      cur = ''
    } else cur += c
  }
  cells.push(cur)
  return cells
}

const num = (s: string | undefined) => {
  const n = parseFloat((s ?? '').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

const isoOf = (mdy: string) => {
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(mdy)
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : ''
}

/** Each "Metric" block of the export, by name, as rows of cells. */
function blocks(text: string): { range: string; byName: Map<string, string[][]> } {
  const byName = new Map<string, string[][]>()
  let range = ''
  let rows: string[][] | null = null
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!raw.trim()) {
      rows = null
      continue
    }
    const cells = splitLine(raw)
    if (cells[0] === 'Date range') range = cells[1] ?? ''
    else if (cells[0] === 'Metric') {
      rows = []
      byName.set(cells[1] ?? '', rows)
    } else rows?.push(cells)
  }
  return { range, byName }
}

/** Throws a plain sentence if the file is not a Clarity dashboard export. */
export function parseClarityCsv(text: string): ClaritySnapshot {
  const { range, byName } = blocks(text)
  const [start, end] = range.split(' - ').map(isoOf)
  if (!start || !end || !byName.has('Sessions')) throw new Error('That does not look like a Clarity dashboard export. Export the dashboard from Clarity as CSV and try again.')

  /** The number in the column after the label, for the row whose label (second cell) matches. */
  const value = (block: string, label: string, col = 2) => num(byName.get(block)?.find((r) => r[1].trim() === label)?.[col])
  const list = (block: string): Counted[] =>
    (byName.get(block) ?? []).filter((r) => r[1]?.trim() && r[2] !== undefined && /^\d/.test(r[2])).map((r) => ({ label: r[1].trim(), sessions: num(r[2]) }))

  const countries = new Map<string, number>()
  for (const r of byName.get('All users') ?? []) if (r[1] && r[1] !== 'User id') countries.set(r[3], (countries.get(r[3]) ?? 0) + num(r[2]))

  const errors = byName.get('JavaScript errors') ?? []
  const insight = (label: string) => value('Insights', label)

  return {
    rangeStart: start,
    rangeEnd: end,
    sessions: value('Sessions', 'Total sessions'),
    botSessions: value('Sessions', 'Bot sessions'),
    pagesPerSession: value('Pages per session', 'Average'),
    scrollDepth: value('Scroll depth', 'Average'),
    activeSeconds: value('Active time spent', 'Active time'),
    totalSeconds: value('Active time spent', 'Total time'),
    uniqueUsers: value('Users overview', 'Unique users'),
    newUserSessions: value('Users overview', 'Sessions with new users'),
    returningSessions: value('Users overview', 'Sessions with returning users'),
    countries: [...countries].map(([label, sessions]) => ({ label, sessions })).sort((a, b) => b.sessions - a.sessions),
    rageClicks: insight('Rage clicks'),
    deadClicks: insight('Dead click'),
    excessiveScrolling: insight('Excessive scrolling'),
    quickBacks: insight('Quick back click'),
    browsers: list('Browsers'),
    topPages: list('Top pages'),
    events: list('Smart events'),
    referrers: list('Referrer'),
    jsErrors: errors.filter((r) => r[1]?.trim() && !/total javascript errors/i.test(r[1]) && /^\d/.test(r[2] ?? '')).map((r) => ({ label: r[1].trim(), sessions: num(r[2]) })),
    performance: {
      score: value('Performance overview', 'Score'),
      lcpSeconds: value('Performance overview', 'LCP (Largest Contentful Paint)'),
      inpMs: value('Performance overview', 'INP (Interaction to Next Paint)'),
      cls: value('Performance overview', 'CLS (Cumulative Layout Shift)'),
    },
  }
}

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/

/** The host of a page address or a referrer, without "www.". */
export const hostOf = (s: string) => {
  try {
    return new URL(/^https?:\/\//.test(s) ? s : `https://${s}`).hostname.replace(/^www\./, '')
  } catch {
    return s.replace(/^www\./, '')
  }
}

/** Sessions on a local copy of the site: testing, not visitors. The export lists only the busiest pages, so this is a minimum. */
export const localSessions = (s: ClaritySnapshot) => s.topPages.filter((p) => LOCAL.test(hostOf(p.label))).reduce((n, p) => n + p.sessions, 0)

/**
 * Where a visit or a lead came from. channelOf gives the ones a referrer can show; a website lead's note of how it
 * arrived (lib/cameFrom) can also say Text messages, from a link's campaign tags, or Typed in or unknown, when it had
 * no link at all.
 */
export type Channel =
  | 'Our own site'
  | 'Local testing'
  | 'Google'
  | 'Bing'
  | 'ChatGPT and other AI'
  | 'Facebook and Instagram'
  | 'Email'
  | 'Text messages'
  | 'Typed in or unknown'
  | 'Other'

/** AI assistants that link to the pages they cite. Checked before Google, since Gemini lives on google.com. */
const AI = /(^|\.)(chatgpt\.com|chat\.openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com|copilot\.cloud\.microsoft|meta\.ai|chat\.deepseek\.com|chat\.mistral\.ai|grok\.com|you\.com|phind\.com|poe\.com)$/

/** Where a visit came from, from the referrer Clarity recorded. */
export function channelOf(referrer: string): Channel {
  const h = hostOf(referrer).toLowerCase()
  if (LOCAL.test(h)) return 'Local testing'
  if (h === 'ts9designs.com' || h.endsWith('.ts9designs.com')) return 'Our own site'
  if (AI.test(h)) return 'ChatGPT and other AI'
  if (/(^|\.)google\.[a-z.]+$/.test(h) && !h.startsWith('com.')) return 'Google'
  if (h === 'bing.com' || h.endsWith('.bing.com')) return 'Bing'
  if (/(^|\.)(facebook|instagram|fb)\.com$/.test(h) || h === 'l.instagram.com') return 'Facebook and Instagram'
  if (h === 'com.google.android.gm' || /(^|\.)(mail|outlook)\./.test(h) || /^(mail|outlook)\./.test(h)) return 'Email'
  return 'Other'
}

export function channels(s: ClaritySnapshot): Counted[] {
  const total = new Map<string, number>()
  for (const r of s.referrers) total.set(channelOf(r.label), (total.get(channelOf(r.label)) ?? 0) + r.sessions)
  return [...total].map(([label, sessions]) => ({ label, sessions })).sort((a, b) => b.sessions - a.sessions)
}

export const eventCount = (s: ClaritySnapshot, label: string) => s.events.find((e) => e.label === label)?.sessions ?? 0

export const percent = (n: number, of: number) => (of ? `${Math.round((n / of) * 1000) / 10}%` : '0%')

export const minutes = (seconds: number) => `${Math.round((seconds / 60) * 10) / 10} min`
