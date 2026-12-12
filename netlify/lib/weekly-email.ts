import { money, needsFollowUp, type Lead, type ProgressEntry } from '../../src/lib/leads'
import type { MailchimpSummary } from '../../src/lib/mailchimp'
import type { MetaAdsSummary } from '../../src/lib/metaAds'
import { adsWeek, emailWeek } from '../../src/lib/weekly'

interface Input {
  leads: Lead[]
  updates: ProgressEntry[]
  ads: MetaAdsSummary
  email: MailchimpSummary
  /** Today in US Eastern time, YYYY-MM-DD. */
  today: string
  now: Date
  appUrl: string
}

const LIST = 5
const day = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const name = (l: Lead) => (l.name || '(no name)').slice(0, 80)
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const more = (all: unknown[]) => (all.length > LIST ? [`  …and ${all.length - LIST} more`] : [])

/** The Monday email: last week's leads and payments, the coming week's calls, who needs a nudge, and the marketing. */
export function weeklyEmail({ leads, updates, ads, email, today, now, appUrl }: Input) {
  const since = day(today, -7)
  const until = day(today, -1)
  const fresh = leads.filter((l) => l.leadDate >= since && l.leadDate <= until).sort((a, b) => b.leadDate.localeCompare(a.leadDate))
  const calls = leads
    .filter((l) => l.callDate && l.callDate >= today && l.callDate <= day(today, 6) && l.stage !== 'Lost')
    .sort((a, b) => a.callDate!.localeCompare(b.callDate!))
  const nudge = needsFollowUp(leads, updates, today)
  const paid = leads.flatMap((l) => l.payments.filter((p) => p.date >= since && p.date <= until).map((p) => ({ amount: Number(p.amount) || 0, rate: l.rate })))
  const fees = paid.reduce((n, p) => n + p.amount, 0)
  const bonus = paid.reduce((n, p) => n + (p.amount * p.rate) / 100, 0)

  const lines = [
    'Good morning,',
    '',
    `Here is the week of ${short(since)} to ${short(until)}.`,
    '',
    `NEW LEADS: ${fresh.length}`,
    ...(fresh.length
      ? [...fresh.slice(0, LIST).map((l) => `  • ${name(l)}${l.type ? `, ${l.type}` : ''}${l.location ? `, ${l.location}` : ''} (${l.source})`), ...more(fresh)]
      : ['  None came in.']),
    '',
    `CALLS THIS WEEK: ${calls.length}`,
    ...(calls.length
      ? [...calls.slice(0, LIST).map((l) => `  • ${label(l.callDate!)}: ${name(l)}${l.phone ? `, ${l.phone}` : ''}`), ...more(calls)]
      : ['  None booked yet.']),
    '',
    `NEEDS A FOLLOW-UP: ${nudge.length}`,
    ...(nudge.length
      ? [...nudge.slice(0, LIST).map(({ lead, followUp }) => `  • ${name(lead)}: ${followUp.reason}`), ...more(nudge)]
      : ['  Nobody. All caught up.']),
    '',
    paid.length ? `PAID LAST WEEK: ${money(fees)} from ${plural(paid.length, 'payment')} (bonus ${money(bonus)})` : 'PAID LAST WEEK: nothing new',
  ]

  const marketing = [
    ads.configured && ads.week ? `  • ${adsWeek(ads.week, ads.lastWeek).text}` : null,
    email.configured ? `  • ${emailWeek(email.campaigns, now).text}` : null,
  ].filter((x): x is string => x !== null)
  if (marketing.length) lines.push('', 'MARKETING', ...marketing)

  lines.push('', `Open the tracker: ${appUrl}`, '')

  const subject = `Your week: ${plural(fresh.length, 'new lead')}, ${plural(calls.length, 'call')} coming up` +
    (nudge.length ? `, ${nudge.length} to follow up` : '')
  return { subject, text: lines.join('\n') }
}
