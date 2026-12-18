/** A post in a blog's feed. */
export interface Post {
  title: string
  at: number
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

const clean = (raw: string) =>
  raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&(\w+);/g, (m, name: string) => ENTITIES[name] ?? m)
    .replace(/\s+/g, ' ')
    .trim()

const tag = (block: string, names: string[]) => {
  for (const name of names) {
    const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))
    if (m) return clean(m[1])
  }
  return ''
}

/** The posts in an RSS or Atom feed, with when each was published. Posts without a title or date are left out. */
export function parseFeed(xml: string): Post[] {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) ?? []
  return blocks
    .map((b) => ({ title: tag(b, ['title']), at: Date.parse(tag(b, ['pubDate', 'published', 'dc:date', 'updated'])) }))
    .filter((p) => p.title && !Number.isNaN(p.at))
}

/** Reads a feed, or gives no posts if it can't be read in a few seconds. */
export async function readFeed(url: string): Promise<Post[]> {
  try {
    if (!/^https?:\/\//i.test(url)) return []
    const res = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' } })
    if (!res.ok) return []
    return parseFeed((await res.text()).slice(0, 2_000_000))
  } catch (e) {
    console.error(e)
    return []
  }
}

/** How a blog email is listed: its posts' titles, or a plain name when they can't be matched. */
export function blogLabel(posts: Post[]): string {
  if (!posts.length) return 'Blog email'
  const [first, ...rest] = [...posts].sort((a, b) => b.at - a.at)
  return `Blog: ${first.title}${rest.length ? ` + ${rest.length} more` : ''}`
}
