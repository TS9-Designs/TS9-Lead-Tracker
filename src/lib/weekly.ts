import { money } from './leads'
import type { MailchimpCampaign } from './mailchimp'
import type { AdPeriod } from './metaAds'

/** A sentence for the dashboard, and whether the news is good, bad or neither. */
export interface WeekNews {
  text: string
  tone: 'good' | 'bad' | 'neutral'
}

const leads = (n: number) => `${n} ${n === 1 ? 'lead' : 'leads'}`
const pct = (r: number) => `${Math.round(r * 1000) / 10}%`

/** How the ads did over the last 7 days, against the 7 before. */
export function adsWeek(week: AdPeriod, before: AdPeriod): WeekNews {
  if (!week.spend && !before.spend) return { text: 'No ads ran in the last two weeks.', tone: 'neutral' }
  if (!week.spend) return { text: `No ads ran this week. The week before they brought ${leads(before.leads)} for ${money(before.spend)}.`, tone: 'bad' }
  if (!week.leads)
    return {
      text: `Ads spent ${money(week.spend)} this week but brought no leads${before.leads ? `, after ${leads(before.leads)} the week before` : ''}.`,
      tone: 'bad',
    }

  const cost = week.spend / week.leads
  const head = `Ads brought ${leads(week.leads)} this week at ${money(cost)} each`
  if (!before.leads) return { text: `${head}, after none the week before.`, tone: 'good' }
  const costBefore = before.spend / before.leads
  const more = week.leads > before.leads
  const fewer = week.leads < before.leads
  const cheaper = cost < costBefore * 0.95
  const dearer = cost > costBefore * 1.05
  const vs = more ? `up from ${before.leads}` : fewer ? `down from ${before.leads}` : 'the same as the week before'
  const price = cheaper ? `, and each cost less than last week's ${money(costBefore)}` : dearer ? `, and each cost more than last week's ${money(costBefore)}` : ''
  const tone = (more || cheaper) && !(fewer || dearer) ? 'good' : (fewer || dearer) && !(more || cheaper) ? 'bad' : 'neutral'
  return { text: `${head}, ${vs}${price}.`, tone }
}

/** Opens and clicks across a week's emails, weighted by how many people each went to. */
function rates(sent: MailchimpCampaign[]) {
  const counted = sent.filter((c) => c.openRate !== null && c.recipients > 0)
  const people = counted.reduce((n, c) => n + c.recipients, 0)
  if (!people) return null
  return {
    open: counted.reduce((n, c) => n + c.recipients * (c.openRate ?? 0), 0) / people,
    click: counted.reduce((n, c) => n + c.recipients * (c.clickRate ?? 0), 0) / people,
  }
}

/** How the emails sent in the 7 days up to `now` did, against those sent the 7 days before. */
export function emailWeek(campaigns: MailchimpCampaign[], now: Date): WeekNews {
  const ago = (c: MailchimpCampaign) => (now.getTime() - new Date(c.sentAt).getTime()) / 86_400_000
  const week = campaigns.filter((c) => ago(c) < 7)
  const before = campaigns.filter((c) => ago(c) >= 7 && ago(c) < 14)
  const r = rates(week)
  const rb = rates(before)
  const emails = (n: number) => (n === 1 ? '1 email' : `${n} emails`)

  if (!week.length)
    return {
      text: before.length
        ? `No emails went out this week. The week before, ${emails(before.length)}${rb ? ` opened by ${pct(rb.open)}` : ''}.`
        : 'No emails went out in the last two weeks.',
      tone: 'neutral',
    }
  const head = `${emails(week.length)} went out this week`
  if (!r) return { text: `${head}. Opens are still coming in.`, tone: 'neutral' }
  const opened = `${head}, opened by ${pct(r.open)} and clicked by ${pct(r.click)}`
  if (!rb) return { text: `${opened}.`, tone: 'neutral' }
  const points = Math.round((r.open - rb.open) * 1000) / 10
  if (Math.abs(points) < 1) return { text: `${opened}, about the same as the week before.`, tone: 'neutral' }
  return {
    text: `${opened}. Opens are ${points > 0 ? 'up' : 'down'} ${Math.abs(points)} points on the week before.`,
    tone: points > 0 ? 'good' : 'bad',
  }
}
