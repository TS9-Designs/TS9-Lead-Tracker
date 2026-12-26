import { describe, expect, it } from 'vitest'
import { channelOf, channels, eventCount, hostOf, localSessions, minutes, parseClarityCsv, percent, splitLine } from '../../src/lib/clarity'

// Invented numbers in the shape of Clarity's dashboard export.
const CSV = `"Project name","Example Site"
"Date range","11/01/2026 12:00 AM - 12/23/2026 11:59 PM"


"Metric","Sessions"
"","Total sessions","200"
"","Bot sessions","40"

"Metric","Pages per session"
"","Average","2.5"

"Metric","Scroll depth"
"","Average","50.5"

"Metric","Active time spent"
"","Active time","90"
"","Total time","300"

"Metric","Users overview"
"","Unique users","120"
"","Sessions with new users","110"
"","Sessions with returning users","90"

"Metric","All users"
"","User id","No. of sessions","Country","Device"
"","aaa","30","Kenya","PC"
"","bbb","10","Kenya","Mobile"
"","ccc","2","United States","PC"

"Metric","Insights","No. of sessions","% of sessions"
"","Rage clicks","1","0.5%"
"","Dead click","10","5%"
"","Excessive scrolling","0","0%"
"","Quick back click","20","10%"

"Metric","Browsers","No. of sessions","% of sessions"
"","Chrome","100","50%"

"Metric","Top pages","No. of sessions"
"","https://www.example.com/","120"
"","http://127.0.0.1:5500/","30"
"","http://localhost:8791/","5"

"Metric","Smart events","No. of sessions","% of sessions"
"","Request quote","20","10%"
"","Contact us","8","4%"

"Metric","Referrer","No. of sessions"
"","www.example.com","60"
"","127.0.0.1","25"
"","www.google.com","12"
"","l.facebook.com","7"
"","m.facebook.com","5"
"","l.instagram.com","4"
"","com.google.android.gm","3"
"","www.bing.com","2"
"","news.example.org","1"

"Metric","JavaScript errors"
"","Sessions with JavaScript errors"
""," total JavaScript errors","3"
"","","No. of sessions","% of sessions"
"","error, with a comma","2","66%"
"","other error","1","33%"

"Metric","Performance overview"
"","Score","85.45"
"","LCP (Largest Contentful Paint)","1.683s"
"","INP (Interaction to Next Paint)","258ms"
"","CLS (Cumulative Layout Shift)","0s"

"Metric","Bot traffic"
"webScraperBotSessions","17"
`

describe('reading a Clarity export', () => {
  const s = parseClarityCsv(CSV)
  it('gets the dates and headline numbers', () => {
    expect(s).toMatchObject({ rangeStart: '2026-11-01', rangeEnd: '2026-12-23', sessions: 200, botSessions: 40, uniqueUsers: 120, newUserSessions: 110, returningSessions: 90 })
    expect(s.pagesPerSession).toBe(2.5)
    expect(s.scrollDepth).toBe(50.5)
    expect([s.activeSeconds, s.totalSeconds]).toEqual([90, 300])
  })
  it('gets friction, speed and the lists', () => {
    expect(s).toMatchObject({ rageClicks: 1, deadClicks: 10, quickBacks: 20, excessiveScrolling: 0 })
    expect(s.performance).toEqual({ score: 85.45, lcpSeconds: 1.683, inpMs: 258, cls: 0 })
    expect(s.topPages[0]).toEqual({ label: 'https://www.example.com/', sessions: 120 })
    expect(s.events).toHaveLength(2)
    expect(eventCount(s, 'Request quote')).toBe(20)
    expect(eventCount(s, 'Nothing')).toBe(0)
  })
  it('keeps error messages with commas whole and skips the totals row', () => {
    expect(s.jsErrors).toEqual([{ label: 'error, with a comma', sessions: 2 }, { label: 'other error', sessions: 1 }])
  })
  it('counts sessions by country without keeping user ids', () => {
    expect(s.countries).toEqual([{ label: 'Kenya', sessions: 40 }, { label: 'United States', sessions: 2 }])
    expect(JSON.stringify(s)).not.toContain('aaa')
  })
  it('finds sessions on local test addresses', () => {
    expect(localSessions(s)).toBe(35)
  })
  it('refuses a file that is not a Clarity export', () => {
    expect(() => parseClarityCsv('a,b\n1,2')).toThrow(/Clarity/)
    expect(() => parseClarityCsv('')).toThrow(/Clarity/)
  })
  it('copes with a byte-order mark and Windows line endings', () => {
    expect(parseClarityCsv(`\uFEFF${CSV.replace(/\n/g, '\r\n')}`).sessions).toBe(200)
  })
})

describe('where visits came from', () => {
  it('names each channel', () => {
    expect(channelOf('127.0.0.1')).toBe('Local testing')
    expect(channelOf('www.ts9designs.com')).toBe('Our own site')
    expect(channelOf('www.google.com')).toBe('Google')
    expect(channelOf('com.google.android.gm')).toBe('Email')
    expect(channelOf('l.instagram.com')).toBe('Facebook and Instagram')
    expect(channelOf('m.facebook.com')).toBe('Facebook and Instagram')
    expect(channelOf('www.bing.com')).toBe('Bing')
    expect(channelOf('news.example.org')).toBe('Other')
  })
  it('gives AI assistants their own channel, Gemini included', () => {
    expect(channelOf('chatgpt.com')).toBe('ChatGPT and other AI')
    expect(channelOf('https://www.perplexity.ai/')).toBe('ChatGPT and other AI')
    expect(channelOf('gemini.google.com')).toBe('ChatGPT and other AI')
    expect(channelOf('copilot.microsoft.com')).toBe('ChatGPT and other AI')
    expect(channelOf('notchatgpt.com')).toBe('Other')
  })
  it('does not call a lookalike our own site', () => {
    expect(channelOf('ts9designs.com.evil.example')).toBe('Other')
  })
  it('adds the referrers up by channel, biggest first', () => {
    const c = channels(parseClarityCsv(CSV))
    expect(c[0].label).toBe('Other')
    expect(Object.fromEntries(c.map((x) => [x.label, x.sessions]))).toMatchObject({ 'Local testing': 25, Google: 12, 'Facebook and Instagram': 16, Email: 3, Bing: 2, Other: 61 })
  })
})

describe('small helpers', () => {
  it('reads hosts', () => {
    expect(hostOf('https://www.example.com/a?b=1')).toBe('example.com')
    expect(hostOf('http://127.0.0.1:5500/')).toBe('127.0.0.1')
    expect(hostOf('www.google.com')).toBe('google.com')
  })
  it('formats', () => {
    expect(percent(1, 3)).toBe('33.3%')
    expect(percent(1, 0)).toBe('0%')
    expect(minutes(96)).toBe('1.6 min')
    expect(splitLine('"a, b","c""d",e')).toEqual(['a, b', 'c"d', 'e'])
  })
})
