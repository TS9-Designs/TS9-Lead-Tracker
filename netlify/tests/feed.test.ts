import { describe, expect, it } from 'vitest'
import { blogLabel, parseFeed } from '../lib/feed'
import { nameBlogEmails, nameScheduledBlog } from '../functions/mailchimp-summary'

const rss = `<?xml version="1.0"?><rss><channel><title>TS9 blog</title>
  <item><title><![CDATA[Kitchen remodel costs & timelines]]></title><pubDate>Mon, 14 Dec 2026 15:00:00 GMT</pubDate></item>
  <item><title>Permits in 2026 &#8211; what to know</title><pubDate>Wed, 09 Dec 2026 15:00:00 GMT</pubDate></item>
  <item><title>No date</title></item>
</channel></rss>`

const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Blog</title>
  <entry><title type="html">Deck &amp; patio ideas</title><published>2026-12-01T10:00:00Z</published></entry>
</feed>`

describe('parseFeed', () => {
  it('reads titles and dates from RSS, leaving out posts without a date', () => {
    expect(parseFeed(rss)).toEqual([
      { title: 'Kitchen remodel costs & timelines', at: Date.parse('2026-12-14T15:00:00Z') },
      { title: 'Permits in 2026 – what to know', at: Date.parse('2026-12-09T15:00:00Z') },
    ])
  })

  it('reads Atom feeds too, and not the feed’s own title', () => {
    expect(parseFeed(atom)).toEqual([{ title: 'Deck & patio ideas', at: Date.parse('2026-12-01T10:00:00Z') }])
  })
})

describe('blogLabel', () => {
  it('names the newest post and counts the rest', () => {
    expect(blogLabel([{ title: 'Older', at: 1 }, { title: 'Newer', at: 2 }])).toBe('Blog: Newer + 1 more')
    expect(blogLabel([{ title: 'Only', at: 1 }])).toBe('Blog: Only')
    expect(blogLabel([])).toBe('Blog email')
  })
})

describe('nameBlogEmails', () => {
  const feed = 'https://ts9.example/feed'
  const blog = (send_time: string) => ({ type: 'rss', rss_opts: { feed_url: feed, frequency: 'weekly' }, settings: { subject_line: 'New blogs' }, send_time, emails_sent: 1 })

  it('gives each blog email the posts published since the one before, and leaves other emails alone', () => {
    const campaigns = [
      blog('2026-12-15T14:00:00Z'),
      { settings: { subject_line: 'Winter news' }, send_time: '2026-12-12T14:00:00Z', emails_sent: 1 },
      blog('2026-12-10T14:00:00Z'),
      blog('2026-11-20T14:00:00Z'),
    ]
    expect(nameBlogEmails(campaigns, new Map([[feed, parseFeed(rss)]]))).toEqual([
      'Blog: Kitchen remodel costs & timelines',
      null,
      'Blog: Permits in 2026 – what to know',
      // Its week before had no posts in the feed.
      'Blog email',
    ])
  })
})

describe('nameScheduledBlog', () => {
  const feed = 'https://ts9.example/feed'
  const feeds = new Map([[feed, parseFeed(rss)]])
  const now = Date.parse('2026-12-18T12:00:00Z')
  const scheduled = (last_sent?: string) => ({
    type: 'rss',
    rss_opts: { feed_url: feed, frequency: 'weekly', last_sent },
    settings: { subject_line: 'New blogs' },
    send_time: '2026-12-21T14:00:00Z',
  })

  it('names it after the posts published since the blog email last went out', () => {
    expect(nameScheduledBlog(scheduled('2026-12-01T14:00:00Z'), feeds, now)).toBe('Blog: Kitchen remodel costs & timelines + 1 more')
    expect(nameScheduledBlog(scheduled('2026-12-10T14:00:00Z'), feeds, now)).toBe('Blog: Kitchen remodel costs & timelines')
  })

  it('says it is waiting when nothing new has been posted, and leaves other emails alone', () => {
    expect(nameScheduledBlog(scheduled('2026-12-15T14:00:00Z'), feeds, now)).toBe('Blog email · waiting for a new post')
    expect(nameScheduledBlog({ settings: { subject_line: 'Holiday hours' }, send_time: '2026-12-21T14:00:00Z' }, feeds, now)).toBeNull()
  })

  it('looks back over its schedule when Mailchimp gives no last send', () => {
    expect(nameScheduledBlog(scheduled(), feeds, now)).toBe('Blog: Kitchen remodel costs & timelines')
  })
})
