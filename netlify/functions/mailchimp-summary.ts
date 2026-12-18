import { json, teamMember, type Env } from '../lib/server'
import { blogLabel, readFeed, type Post } from '../lib/feed'
import type { MailchimpCampaign, MailchimpSummary, ScheduledSend, TextSend } from '../../src/lib/mailchimp'

interface ListsReply {
  lists: { stats: { member_count: number; total_contacts: number } }[]
}

interface RssOpts {
  feed_url?: string
  frequency?: string
  /** When the RSS campaign last sent an email. */
  last_sent?: string
}

interface RssParentsReply {
  campaigns: { id: string; rss_opts?: RssOpts }[]
}

interface CampaignsReply {
  campaigns: {
    type?: string
    parent_campaign_id?: string
    rss_opts?: RssOpts
    settings: { subject_line?: string; title?: string }
    send_time: string
    emails_sent: number
    report_summary?: { open_rate?: number; click_rate?: number }
  }[]
}

interface ScheduledReply {
  campaigns: {
    type?: string
    rss_opts?: RssOpts
    settings: { subject_line?: string; title?: string }
    send_time: string
    recipients?: { recipient_count?: number }
  }[]
}

interface SmsReply {
  sms_campaigns: { name?: string; status?: string; send_time?: string | null; recipient_count?: number }[]
}

/** How far back the texts go: enough for the weekly chart and a credit month. */
const TEXT_DAYS = 70
// Mailchimp doesn't list its SMS statuses: a draft, paused or cancelled text is never counted, and one with a
// send time still to come is scheduled, whatever its status says.
const SHELVED = /draft|save|cancel|paus/i
const UNSENT = /draft|save|schedul|cancel|paus/i

/** SMS campaigns that have gone out lately, newest first. */
export function sentTexts(reply: SmsReply, now = Date.now()): TextSend[] {
  const from = now - TEXT_DAYS * 86_400_000
  return (reply.sms_campaigns ?? [])
    .filter((c) => c.send_time && !UNSENT.test(c.status ?? ''))
    .map((c) => ({ sentAt: c.send_time!, texts: c.recipient_count ?? 0, at: Date.parse(c.send_time!) }))
    .filter((c) => c.at >= from && c.at <= now)
    .sort((a, b) => b.at - a.at)
    .map(({ sentAt, texts }) => ({ sentAt, texts }))
}

const DAY = 86_400_000
const EVERY: Record<string, number> = { daily: DAY, weekly: 7 * DAY, monthly: 31 * DAY }

/**
 * Blog (RSS) emails all share one subject, so each is named after the posts it carried: those published after
 * the blog email before it, or within its schedule's day, week or month for the oldest one listed.
 */
export function nameBlogEmails(
  campaigns: CampaignsReply['campaigns'],
  feeds: Map<string, Post[]>,
): (string | null)[] {
  return campaigns.map((c, i) => {
    const feed = c.type === 'rss' ? c.rss_opts?.feed_url : undefined
    if (!feed) return null
    const at = Date.parse(c.send_time)
    const before = campaigns.slice(i + 1).find((o) => o.type === 'rss' && o.rss_opts?.feed_url === feed)
    const from = before ? Date.parse(before.send_time) : at - (EVERY[c.rss_opts?.frequency ?? ''] ?? 7 * DAY)
    return blogLabel((feeds.get(feed) ?? []).filter((p) => p.at > from && p.at <= at))
  })
}

/**
 * A scheduled blog email carries the posts published since the RSS campaign last sent. With none yet,
 * Mailchimp skips the send, so the name says it is waiting for one.
 */
export function nameScheduledBlog(c: ScheduledReply['campaigns'][number], feeds: Map<string, Post[]>, now = Date.now()): string | null {
  const feed = c.rss_opts?.feed_url
  if (c.type !== 'rss' || !feed) return null
  const last = c.rss_opts?.last_sent ? Date.parse(c.rss_opts.last_sent) : NaN
  const from = Number.isNaN(last) ? now - (EVERY[c.rss_opts?.frequency ?? ''] ?? 7 * DAY) : last
  const posts = (feeds.get(feed) ?? []).filter((p) => p.at > from && p.at <= now)
  return posts.length ? blogLabel(posts) : 'Blog email · waiting for a new post'
}

/** Texts set to go out, soonest first. */
export function scheduledTexts(reply: SmsReply, now = Date.now()): ScheduledSend[] {
  return (reply.sms_campaigns ?? [])
    .filter((c) => c.send_time && Date.parse(c.send_time) > now && !SHELVED.test(c.status ?? ''))
    .sort((a, b) => Date.parse(a.send_time!) - Date.parse(b.send_time!))
    .map((c) => ({ name: c.name || 'Text', sendAt: c.send_time!, recipients: c.recipient_count ?? 0 }))
}

/** Audience size and recent email results from Mailchimp. Only totals leave here, never contacts. */
export async function readMailchimp(env: Env): Promise<MailchimpSummary> {
  const key = env.MAILCHIMP_API_KEY ?? ''
  const server = key.split('-')[1] ?? ''
  if (!/^[a-z]+\d+$/.test(server)) return { configured: false }

  const get = async <T>(path: string): Promise<T> => {
    const res = await fetch(`https://${server}.api.mailchimp.com/3.0/${path}`, {
      headers: { Authorization: `Basic ${Buffer.from(`ts9:${key}`).toString('base64')}` },
    })
    if (!res.ok) throw new Error(`Mailchimp ${path.split('?')[0]} failed (${res.status})`)
    return (await res.json()) as T
  }

  const [lists, sent, scheduled, sms] = await Promise.all([
    // Mailchimp reports total_contacts as 0 unless it is asked for.
    get<ListsReply>('lists?count=1&include_total_contacts=true&fields=lists.stats.member_count,lists.stats.total_contacts'),
    get<CampaignsReply>(
      'campaigns?status=sent&sort_field=send_time&sort_dir=DESC&count=10' +
        '&fields=campaigns.type,campaigns.parent_campaign_id,campaigns.rss_opts.feed_url,campaigns.rss_opts.frequency,' +
        'campaigns.settings.subject_line,campaigns.settings.title,campaigns.send_time,campaigns.emails_sent,campaigns.report_summary',
    ),
    get<ScheduledReply>(
      'campaigns?status=schedule&sort_field=send_time&sort_dir=ASC&count=10' +
        '&fields=campaigns.type,campaigns.rss_opts.feed_url,campaigns.rss_opts.frequency,campaigns.rss_opts.last_sent,' +
        'campaigns.settings.subject_line,campaigns.settings.title,campaigns.send_time,campaigns.recipients.recipient_count',
    ).catch((e: unknown) => (console.error(e), null)),
    // An account without SMS answers with an error; the emails still show.
    get<SmsReply>('sms-campaigns?count=1000&fields=sms_campaigns.status,sms_campaigns.send_time,sms_campaigns.recipient_count').catch(
      (e: unknown) => (console.error(e), null),
    ),
  ])

  // A sent blog email may carry its feed itself, or leave it on the RSS campaign that sends it.
  const orphans = sent.campaigns.filter((c) => c.type === 'rss' && !c.rss_opts?.feed_url && c.parent_campaign_id)
  if (orphans.length) {
    const parents = await get<RssParentsReply>('campaigns?type=rss&count=50&fields=campaigns.id,campaigns.rss_opts.feed_url,campaigns.rss_opts.frequency').catch(
      (e: unknown) => (console.error(e), { campaigns: [] }),
    )
    for (const c of orphans) c.rss_opts = parents.campaigns.find((p) => p.id === c.parent_campaign_id)?.rss_opts
  }
  const upcoming = scheduled?.campaigns ?? []
  const feedUrls = [...new Set([...sent.campaigns, ...upcoming].flatMap((c) => (c.type === 'rss' && c.rss_opts?.feed_url ? [c.rss_opts.feed_url] : [])))]
  const feeds = new Map(await Promise.all(feedUrls.map(async (url) => [url, await readFeed(url)] as const)))
  const blogNames = nameBlogEmails(sent.campaigns, feeds)

  const stats = lists.lists[0]?.stats
  return {
    configured: true,
    contacts: stats?.total_contacts ?? 0,
    emailSubscribers: stats?.member_count ?? 0,
    campaigns: sent.campaigns.map((c, i): MailchimpCampaign => ({
      subject: blogNames[i] ?? (c.settings.subject_line || c.settings.title || '(no subject)'),
      sentAt: c.send_time,
      recipients: c.emails_sent,
      openRate: c.report_summary?.open_rate ?? null,
      clickRate: c.report_summary?.click_rate ?? null,
    })),
    texts: sms && sentTexts(sms),
    scheduledEmails: upcoming.map((c) => ({
      name: nameScheduledBlog(c, feeds) ?? (c.settings.subject_line || c.settings.title || '(no subject)'),
      sendAt: c.send_time,
      recipients: c.recipients?.recipient_count ?? 0,
    })),
    scheduledTexts: sms ? scheduledTexts(sms) : [],
  }
}

/** The dashboard's Mailchimp figures, for signed-in team members. */
export async function handleMailchimp(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'GET') return json(405, { error: 'GET only' })
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return json(500, { error: 'Not configured' })
  if (!(await teamMember(req, env))) return json(401, { error: 'Sign in first' })
  return json(200, await readMailchimp(env))
}

export default async (req: Request) => {
  try {
    return await handleMailchimp(req, process.env as Env)
  } catch (e) {
    console.error(e)
    return json(502, { error: 'Mailchimp did not answer' })
  }
}

export const config = { path: '/api/mailchimp-summary' }
