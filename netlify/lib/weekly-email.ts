import { money, needsFollowUp, type Lead, type ProgressEntry } from '../../src/lib/leads'
import type { MailchimpSummary } from '../../src/lib/mailchimp'
import type { MetaAdsSummary } from '../../src/lib/metaAds'
import { adsWeek, emailWeek, type WeekNews } from '../../src/lib/weekly'

interface Input {
  /** Who it's for, as in "Good morning, Nadif". */
  name: string
  leads: Lead[]
  updates: ProgressEntry[]
  ads: MetaAdsSummary
  email: MailchimpSummary
  /** Today in US Eastern time, YYYY-MM-DD. */
  today: string
  now: Date
  appUrl: string
}

interface Item { title: string; detail: string }
interface Section { title: string; items: Item[]; empty: string }

const LIST = 5
const C = { navy: '#0f172a', gold: '#d5a80f', page: '#f4f5f7', line: '#e4e6e8', muted: '#5f6877', good: '#1f6f43', bad: '#9b3b32' }
const FONT = "'Montserrat', 'Helvetica Neue', Helvetica, Arial, sans-serif"

const day = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const label = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const leadName = (l: Lead) => (l.name || '(no name)').slice(0, 80)
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const join = (...parts: string[]) => parts.filter(Boolean).join(' · ')

/** The Monday email: last week's leads and payments, the coming week's calls, who needs a nudge, and the marketing. */
export function weeklyEmail({ name, leads, updates, ads, email, today, now, appUrl }: Input) {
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

  const sections: Section[] = [
    { title: 'New leads', empty: 'None came in.', items: fresh.map((l) => ({ title: leadName(l), detail: join(l.type, l.location, l.source) })) },
    { title: 'Calls this week', empty: 'None booked yet.', items: calls.map((l) => ({ title: leadName(l), detail: join(label(l.callDate!), l.phone) })) },
    { title: 'Needs a follow-up', empty: 'Nobody. All caught up.', items: nudge.map(({ lead, followUp }) => ({ title: leadName(lead), detail: followUp.reason })) },
  ]
  const paidLine = paid.length ? `${money(fees)} from ${plural(paid.length, 'payment')} (bonus ${money(bonus)})` : 'Nothing new'
  const marketing: WeekNews[] = [
    ...(ads.configured && ads.week ? [adsWeek(ads.week, ads.lastWeek)] : []),
    ...(email.configured ? [emailWeek(email.campaigns, now)] : []),
  ]
  const greeting = `Good morning, ${name}`
  const range = `${short(since)} to ${short(until)}`

  const text = [
    `${greeting},`,
    '',
    `Here is the week of ${range}.`,
    ...sections.flatMap((s) => [
      '',
      `${s.title.toUpperCase()}: ${s.items.length}`,
      ...(s.items.length ? s.items.slice(0, LIST).map((i) => `  • ${i.title}${i.detail ? ` — ${i.detail}` : ''}`) : [`  ${s.empty}`]),
      ...(s.items.length > LIST ? [`  …and ${s.items.length - LIST} more`] : []),
    ]),
    '',
    `PAID LAST WEEK: ${paidLine}`,
    ...(marketing.length ? ['', 'MARKETING', ...marketing.map((m) => `  • ${m.text}`)] : []),
    '',
    `Open the tracker: ${appUrl}`,
    '',
  ].join('\n')

  const stats = [
    [String(fresh.length), 'New leads'],
    [String(calls.length), 'Calls this week'],
    [String(nudge.length), 'To follow up'],
    [money(fees), 'Paid last week'],
  ]
  const tone = (t: WeekNews['tone']) => (t === 'good' ? C.good : t === 'bad' ? C.bad : C.muted)
  const heading = (title: string, count?: number) =>
    `<tr><td style="padding:28px 32px 8px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.muted}">${esc(title)}${
      count === undefined ? '' : ` <span style="display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:${count ? C.navy : C.line};color:${count ? '#fff' : C.muted};letter-spacing:0">${count}</span>`
    }</td></tr>`
  const row = (inner: string, last: boolean) =>
    `<tr><td style="padding:10px 0;${last ? '' : `border-bottom:1px solid ${C.line};`}font-size:14px;line-height:1.45">${inner}</td></tr>`
  const list = (s: Section) => {
    const shown = s.items.slice(0, LIST)
    const rows = shown.length
      ? shown.map((i, n) => row(`<strong style="color:${C.navy}">${esc(i.title)}</strong>${i.detail ? `<br><span style="color:${C.muted}">${esc(i.detail)}</span>` : ''}`, n === shown.length - 1 && s.items.length <= LIST))
      : [row(`<span style="color:${C.muted}">${esc(s.empty)}</span>`, true)]
    if (s.items.length > LIST) rows.push(row(`<span style="color:${C.muted}">…and ${s.items.length - LIST} more</span>`, true))
    return `${heading(s.title, s.items.length)}<tr><td style="padding:0 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join('')}</table></td></tr>`
  }

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(greeting)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.navy}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid ${C.line}">
<tr><td style="background:${C.navy};padding:32px;border-bottom:4px solid ${C.gold}">
<div style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.gold}">ts9designs · week of ${esc(range)}</div>
<h1 style="margin:10px 0 6px;font-size:28px;line-height:1.2;color:#fff">${esc(greeting)}</h1>
<div style="font-size:15px;line-height:1.5;color:#cbd2dc">Here's how last week went and what's coming up.</div>
</td></tr>
<tr><td style="padding:24px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${stats
    .map(([n, l]) => `<td width="25%" valign="top" style="padding:0 4px"><div style="background:${C.page};border-radius:12px;padding:14px 6px;text-align:center"><div style="font-size:20px;font-weight:700;color:${C.navy}">${esc(n)}</div><div style="margin-top:2px;font-size:11px;color:${C.muted}">${l}</div></div></td>`)
    .join('')}</tr></table></td></tr>
${sections.map(list).join('\n')}
${heading('Paid last week')}<tr><td style="padding:0 32px;font-size:14px;line-height:1.45;color:${paid.length ? C.good : C.muted}">${paid.length ? `<strong>${esc(money(fees))}</strong> from ${plural(paid.length, 'payment')} <span style="color:${C.muted}">· bonus ${esc(money(bonus))}</span>` : 'Nothing new'}</td></tr>
${marketing.length ? `${heading('Marketing')}<tr><td style="padding:0 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${marketing.map((m, n) => row(`<span style="display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:999px;background:${tone(m.tone)}"></span>${esc(m.text)}`, n === marketing.length - 1)).join('')}</table></td></tr>` : ''}
<tr><td style="padding:32px"><a href="${esc(appUrl)}" style="display:inline-block;background:${C.navy};color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:10px">Open the tracker</a></td></tr>
</table>
<div style="max-width:600px;padding:16px 12px;font-size:12px;color:${C.muted};text-align:center">Sent every Monday morning by the TS9 lead tracker.</div>
</td></tr></table>
</body></html>`

  const subject = `Your week: ${plural(fresh.length, 'new lead')}, ${plural(calls.length, 'call')} coming up` +
    (nudge.length ? `, ${nudge.length} to follow up` : '')
  return { subject, text, html }
}
