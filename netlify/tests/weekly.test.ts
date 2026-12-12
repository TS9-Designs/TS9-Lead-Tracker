import { describe, expect, it } from 'vitest'
import { adsWeek, emailWeek } from '../../src/lib/weekly'
import type { MailchimpCampaign } from '../../src/lib/mailchimp'

const ad = (spend: number, leads: number) => ({ spend, leads, reach: 0 })

describe('the week in ads', () => {
  it('says nothing ran when nothing did', () => {
    expect(adsWeek(ad(0, 0), ad(0, 0))).toEqual({ text: 'No ads ran in the last two weeks.', tone: 'neutral' })
  })

  it('cheers more leads that each cost less', () => {
    expect(adsWeek(ad(120, 6), ad(100, 4))).toEqual({
      text: "Ads brought 6 leads this week at $20 each, up from 4, and each cost less than last week's $25.",
      tone: 'good',
    })
  })

  it('warns about fewer leads that each cost more', () => {
    expect(adsWeek(ad(90, 3), ad(100, 5)).tone).toBe('bad')
    expect(adsWeek(ad(90, 3), ad(100, 5)).text).toContain('down from 5')
  })

  it('calls it even when one thing got better and another worse', () => {
    expect(adsWeek(ad(200, 6), ad(100, 4)).tone).toBe('neutral')
  })

  it('flags spend that brought no leads', () => {
    expect(adsWeek(ad(50, 0), ad(60, 3))).toEqual({ text: 'Ads spent $50 this week but brought no leads, after 3 leads the week before.', tone: 'bad' })
  })

  it('notices when ads stopped', () => {
    expect(adsWeek(ad(0, 0), ad(60, 1)).text).toBe('No ads ran this week. The week before they brought 1 lead for $60.')
  })
})

describe('the week in emails', () => {
  const now = new Date('2026-12-12T12:00:00Z')
  const sent = (daysAgo: number, openRate: number | null, recipients = 100, clickRate = 0.02): MailchimpCampaign => ({
    subject: 'x', sentAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(), recipients, openRate, clickRate,
  })

  it('compares this week with the week before, in points', () => {
    expect(emailWeek([sent(2, 0.45), sent(9, 0.4)], now)).toEqual({
      text: '1 email went out this week, opened by 45% and clicked by 2%. Opens are up 5 points on the week before.',
      tone: 'good',
    })
  })

  it('weights each email by how many people it went to', () => {
    expect(emailWeek([sent(1, 0.5, 300), sent(3, 0.1, 100)], now).text).toContain('2 emails went out this week, opened by 40%')
  })

  it('calls a small move about the same', () => {
    expect(emailWeek([sent(2, 0.405), sent(8, 0.4)], now).text).toContain('about the same')
  })

  it('says when none went out', () => {
    expect(emailWeek([sent(10, 0.4)], now).text).toBe('No emails went out this week. The week before, 1 email opened by 40%.')
    expect(emailWeek([sent(30, 0.4)], now).text).toBe('No emails went out in the last two weeks.')
  })
})
