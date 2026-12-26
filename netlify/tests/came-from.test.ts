import { describe, expect, it } from 'vitest'
import {
  arrivalPhrase,
  channelOfTouch,
  cleanCameFrom,
  firstDiffers,
  leadChannel,
  touchDetail,
  websiteLeadsByChannel,
  type CameFrom,
  type Touch,
} from '../../src/lib/cameFrom'
import type { Lead } from '../../src/lib/leads'

const NOW = Date.UTC(2026, 11, 26, 15)
const at = Date.UTC(2026, 11, 3, 18)
const touch = (t: Partial<Touch>): Touch => ({ ref: '', page: '/', at, ...t })

describe('cleaning what the form sent', () => {
  it('keeps a well-formed note as it is', () => {
    const c = { first: touch({ ref: 'www.google.com', page: '/guides/adu-permit-drawings.html' }), last: touch({ utm: { source: 'mailchimp', medium: 'email' }, click: 'mc_cid' }) }
    expect(cleanCameFrom(c, NOW)).toEqual(c)
  })

  it('drops what does not belong and trims what is too long', () => {
    const c = cleanCameFrom(
      {
        first: { ref: '<b>Evil.com</b>', page: 'https://x.example/a', at: '123', utm: { source: 'x'.repeat(300), other: 'y' }, click: 'gclid=abc', extra: 1 },
        last: { ref: 'WWW.Bing.com', page: '/a', at: NOW + 3 * 86_400_000, click: ['gclid'] },
      },
      NOW,
    )
    expect(c?.first).toEqual({ ref: 'bevil.comb', page: '', at: null, utm: { source: 'x'.repeat(100) } })
    expect(c?.last).toEqual({ ref: 'www.bing.com', page: '/a', at: null })
  })

  it('refuses a note with a visit missing, or one that is not an object', () => {
    expect(cleanCameFrom({ first: touch({}) }, NOW)).toBeNull()
    expect(cleanCameFrom('google', NOW)).toBeNull()
    expect(cleanCameFrom(null, NOW)).toBeNull()
  })
})

describe('the channel a visit came through', () => {
  it('reads the referrer', () => {
    expect(channelOfTouch(touch({ ref: 'www.google.com' }))).toBe('Google')
    expect(channelOfTouch(touch({ ref: 'www.bing.com' }))).toBe('Bing')
    expect(channelOfTouch(touch({ ref: 'l.facebook.com' }))).toBe('Facebook and Instagram')
    expect(channelOfTouch(touch({ ref: 'com.google.android.gm' }))).toBe('Email')
    expect(channelOfTouch(touch({ ref: 'www.perplexity.ai' }))).toBe('ChatGPT and other AI')
    expect(channelOfTouch(touch({ ref: 'gemini.google.com' }))).toBe('ChatGPT and other AI')
    expect(channelOfTouch(touch({ ref: 'www.houzz.com' }))).toBe('Other')
  })

  it('calls a visit with no link and no tags typed in or unknown', () => {
    expect(channelOfTouch(touch({}))).toBe('Typed in or unknown')
  })

  it('lets campaign tags win over the referrer', () => {
    expect(channelOfTouch(touch({ ref: 'chatgpt.com', utm: { source: 'chatgpt.com' } }))).toBe('ChatGPT and other AI')
    expect(channelOfTouch(touch({ utm: { source: 'mailchimp', medium: 'sms' } }))).toBe('Text messages')
    expect(channelOfTouch(touch({ ref: 'com.google.android.gm', utm: { source: 'mailchimp', medium: 'email' } }))).toBe('Email')
    expect(channelOfTouch(touch({ ref: 'www.google.com', utm: { source: 'facebook', medium: 'paid' } }))).toBe('Facebook and Instagram')
    expect(channelOfTouch(touch({ utm: { source: 'Google', medium: 'cpc' } }))).toBe('Google')
    expect(channelOfTouch(touch({ utm: { source: 'linkedin' } }))).toBe('Other')
  })

  it('reads ad and email click ids', () => {
    expect(channelOfTouch(touch({ click: 'gclid' }))).toBe('Google')
    expect(channelOfTouch(touch({ click: 'msclkid' }))).toBe('Bing')
    expect(channelOfTouch(touch({ click: 'fbclid' }))).toBe('Facebook and Instagram')
    expect(channelOfTouch(touch({ click: 'mc_cid' }))).toBe('Email')
  })

  it('goes by the latest visit through a link, and says nothing for a lead with no note', () => {
    const cameFrom: CameFrom = { first: touch({ ref: 'www.google.com' }), last: touch({ utm: { medium: 'email' } }) }
    expect(leadChannel({ cameFrom })).toBe('Email')
    expect(leadChannel({ cameFrom: null })).toBeNull()
    expect(leadChannel({})).toBeNull()
  })
})

describe('how a visit reads', () => {
  it('finishes the first progress line', () => {
    expect(arrivalPhrase(touch({ ref: 'www.google.com' }))).toBe('from Google')
    expect(arrivalPhrase(touch({ ref: 'chatgpt.com', utm: { source: 'chatgpt.com' } }))).toBe('from chatgpt.com')
    expect(arrivalPhrase(touch({ click: 'mc_cid' }))).toBe('from an email')
    expect(arrivalPhrase(touch({ utm: { medium: 'sms' } }))).toBe('from a text message')
    expect(arrivalPhrase(touch({ ref: 'www.houzz.com' }))).toBe('from houzz.com')
    expect(arrivalPhrase(touch({}))).toBe('with no link')
  })

  it('lists the facts behind it', () => {
    const t = touch({ ref: 'www.google.com', page: '/guides/adu-permit-drawings.html', at: Date.UTC(2025, 2, 4, 12) })
    expect(touchDetail(t)).toBe('google.com · landed on /guides/adu-permit-drawings.html · Mar 4, 2025')
    expect(touchDetail(touch({ page: '/permit-estimate.html', at: null, utm: { source: 'mailchimp', medium: 'email', campaign: 'Dec 19' }, click: 'mc_cid' }))).toBe(
      'Mailchimp email · campaign mailchimp / email / Dec 19 · landed on /permit-estimate.html',
    )
  })

  it('leaves out a campaign tag that only repeats the site', () => {
    expect(touchDetail(touch({ ref: 'chatgpt.com', page: '/a', at: null, utm: { source: 'chatgpt.com' } }))).toBe('chatgpt.com · landed on /a')
  })

  it('shows the first visit only when it differs', () => {
    const one = touch({ ref: 'www.google.com' })
    expect(firstDiffers({ first: one, last: { ...one } })).toBe(false)
    expect(firstDiffers({ first: one, last: touch({ click: 'mc_cid' }) })).toBe(true)
  })
})

describe('website leads by channel', () => {
  const lead = (source: Lead['source'], cameFrom: CameFrom | null = null) => ({ source, cameFrom }) as Lead
  const google = { first: touch({ ref: 'www.google.com' }), last: touch({ ref: 'www.google.com' }) }

  it('counts website leads by channel, biggest first, with no note counted as not recorded', () => {
    const leads = [lead('Website', google), lead('Website', google), lead('Website'), lead('Meta lead ad', google), lead('Referral')]
    expect(websiteLeadsByChannel(leads)).toEqual([
      { label: 'Google', leads: 2 },
      { label: 'Not recorded', leads: 1 },
    ])
  })
})
