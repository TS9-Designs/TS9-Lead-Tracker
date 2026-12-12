import { afterEach, describe, expect, it, vi } from 'vitest'
import { recipients, sendWeekly } from '../functions/weekly-summary'
import { weeklyEmail } from '../lib/weekly-email'
import type { Lead } from '../../src/lib/leads'

const lead = (o: Partial<Lead>): Lead => ({
  id: o.name ?? 'x', name: 'Test', capturedAt: null, leadDate: '2026-11-01', source: 'Meta lead ad', sizeText: '', band: 'small',
  type: '', location: '', stage: 'Contacted', callDate: null, rate: 5, payments: [], note: '',
  email: '', phone: '', owner: null, position: null, updatedBy: null, updatedAt: '2026-12-13T12:00:00Z', ...o,
})
const today = '2026-12-14' // a Monday
const base = { name: 'Nadif', updates: [], ads: { configured: false as const }, email: { configured: false as const }, today, now: new Date('2026-12-14T13:00:00Z'), appUrl: 'https://t.example' }

describe('the Monday email', () => {
  it('covers last week, the coming week and who needs a nudge', () => {
    const { subject, text } = weeklyEmail({
      ...base,
      leads: [
        lead({ name: 'Avery Stone', leadDate: '2026-12-10', type: 'Kitchen remodel', location: 'Springfield', stage: 'New lead', updatedAt: '2026-12-10T12:00:00Z' }),
        lead({ name: 'Too Old', leadDate: '2026-12-01' }),
        lead({ name: 'Blake Rivers', stage: 'Call booked', callDate: '2026-12-16', phone: '555 0102' }),
        lead({ name: 'Quiet Casey', updatedAt: '2026-12-01T12:00:00Z' }),
        lead({ name: 'Paid Drew', stage: 'Paid / started', payments: [{ date: '2026-12-09', amount: 2000 }, { date: '2026-11-20', amount: 500 }] }),
      ],
    })
    expect(subject).toBe('Your week: 1 new lead, 1 call coming up, 2 to follow up')
    expect(text).toMatch(/^Good morning, Nadif,\n\nHere is the week of Dec 7 to Dec 13\./)
    expect(text).toContain('NEW LEADS: 1\n  • Avery Stone — Kitchen remodel · Springfield · Meta lead ad\n')
    expect(text).not.toContain('Too Old')
    expect(text).toContain('CALLS THIS WEEK: 1\n  • Blake Rivers — Wed, Dec 16 · 555 0102')
    expect(text).toContain('  • Quiet Casey — No update for 13 days.')
    expect(text).toContain('PAID LAST WEEK: $2,000 from 1 payment (bonus $100)')
    expect(text).not.toContain('MARKETING')
    expect(text).toContain('Open the tracker: https://t.example')
  })

  it('has a designed version that greets the reader and escapes what leads typed', () => {
    const { html } = weeklyEmail({ ...base, name: 'Martin', leads: [lead({ name: '<b>Eve</b> & Co', leadDate: '2026-12-10' })] })
    expect(html).toContain('<h1 style="margin:10px 0 6px;font-size:28px;line-height:1.2;color:#fff">Good morning, Martin</h1>')
    expect(html).toContain('&#60;b&#62;Eve&#60;/b&#62; &#38; Co')
    expect(html).not.toContain('<b>Eve')
    expect(html).toContain('href="https://t.example"')
  })

  it('keeps lists short and says when there is nothing', () => {
    const many = Array.from({ length: 7 }, (_, i) => lead({ name: `Lead ${i}`, leadDate: '2026-12-12', stage: 'New lead', updatedAt: '2026-12-12T12:00:00Z' }))
    const { text } = weeklyEmail({ ...base, leads: many })
    expect(text).toContain('  …and 2 more')
    expect(text).toContain('CALLS THIS WEEK: 0\n  None booked yet.')
    expect(weeklyEmail({ ...base, leads: [] }).text).toContain('NEEDS A FOLLOW-UP: 0\n  Nobody. All caught up.')
  })

  it('adds the marketing lines when Meta and Mailchimp are connected', () => {
    const period = (spend: number, leads: number) => ({ spend, leads, reach: 0 })
    const { text } = weeklyEmail({
      ...base,
      leads: [],
      ads: { configured: true, month: period(0, 0), previous: period(0, 0), allTime: period(0, 0), week: period(120, 6), lastWeek: period(100, 4) },
      email: { configured: true, contacts: 1, emailSubscribers: 1, campaigns: [] },
    })
    expect(text).toContain("MARKETING\n  • Ads brought 6 leads this week at $20 each, up from 4, and each cost less than last week's $25.\n  • No emails went out in the last two weeks.")
  })
})

describe('sending it', () => {
  afterEach(() => vi.unstubAllGlobals())
  const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SECRET_KEY: 'k', RESEND_API_KEY: 're_test', NOTIFY_FROM: 'Tracker <t@example.com>' }

  it('reads the list of who gets it', () => {
    expect(recipients('Nadif <nadif@x.com>, team <info@x.com>,  bare@x.com ')).toEqual([
      { name: 'Nadif', email: 'nadif@x.com' },
      { name: 'team', email: 'info@x.com' },
      { name: 'team', email: 'bare@x.com' },
    ])
  })

  it('sends each person their own copy, even when Meta is down', async () => {
    const sent: { to: string[]; subject: string; text: string }[][] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 })
      if (url.includes('/rest/v1/leads')) return ok([{ id: 'L1', name: 'Avery', lead_date: '2026-12-10', stage: 'New lead', payments: [], rate: 5, updated_at: '2026-12-10T12:00:00Z' }])
      if (url.includes('/rest/v1/lead_updates')) return ok([])
      if (url.includes('graph.facebook.com')) return new Response('down', { status: 500 })
      if (url.includes('api.resend.com')) {
        sent.push(JSON.parse(init.body as string))
        return ok({ id: 'e1' })
      }
      throw new Error(`unexpected ${url}`)
    })
    const res = await sendWeekly({ ...env, META_ACCESS_TOKEN: 't', WEEKLY_TO: 'Ann <a@example.com>, Bo <b@example.com>' }, new Date('2026-12-14T13:00:00Z'))
    expect(await res.json()).toEqual({ sent: 2 })
    expect(sent).toHaveLength(1)
    expect(sent[0].map((e) => [e.to, e.text.split('\n')[0]])).toEqual([[['a@example.com'], 'Good morning, Ann,'], [['b@example.com'], 'Good morning, Bo,']])
    expect(sent[0][0].subject).toBe('Your week: 1 new lead, 0 calls coming up, 1 to follow up')
  })

  it('goes to Nadif and info@ when no list is set', async () => {
    const to: string[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.includes('api.resend.com')) to.push(...JSON.parse(init.body as string).flatMap((e: { to: string[] }) => e.to))
      return new Response('[]', { status: 200 })
    })
    await sendWeekly(env, new Date('2026-12-14T13:00:00Z'))
    expect(to).toEqual(['nadif@ts9designs.com', 'info@ts9designs.com'])
  })

  it('does nothing until email is set up', async () => {
    expect(await (await sendWeekly({ SUPABASE_URL: 'x', SUPABASE_SECRET_KEY: 'k' })).json()).toEqual({ skipped: 'not configured' })
  })
})
