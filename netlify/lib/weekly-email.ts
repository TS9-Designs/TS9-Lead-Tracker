import { bonusBalance } from '../../src/lib/bonus'
import { money, needsFollowUp, owedOf, paidTotal, stillOwed, type Lead, type ProgressEntry } from '../../src/lib/leads'
import type { MailchimpSummary } from '../../src/lib/mailchimp'
import type { MetaAdsSummary } from '../../src/lib/metaAds'
import { bySource } from '../../src/lib/sources'
import { adsWeek, emailWeek, type WeekNews } from '../../src/lib/weekly'

/** owner: makes the calls and pays the bonus. marketing: brings the leads in and earns the bonus. team: everything. */
export type Role = 'owner' | 'marketing' | 'team'

interface Input {
  /** Who it's for, as in "Good morning, Nadif". */
  name: string
  role?: Role
  leads: Lead[]
  updates: ProgressEntry[]
  ads: MetaAdsSummary
  email: MailchimpSummary
  /** Today in US Eastern time, YYYY-MM-DD. */
  today: string
  now: Date
  appUrl: string
  /** All bonus paid out so far; left out when payouts can't be read. */
  bonusPaid?: number
}

interface Item { title: string; detail: string; phone?: string }
type Block =
  | { kind: 'list'; title: string; items: Item[]; empty: string; limit?: number }
  | { kind: 'lines'; title: string; lines: WeekNews[] }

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
const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ')
const news = (text: string, tone: WeekNews['tone'] = 'neutral'): WeekNews => ({ text, tone })

/** The Monday email. Each role gets the part of the week they act on first. */
export function weeklyEmail({ name, role = 'team', leads, updates, ads, email, today, now, appUrl, bonusPaid }: Input) {
  const since = day(today, -7)
  const until = day(today, -1)
  const month = today.slice(0, 7)
  const lastMonth = day(`${month}-01`, -1).slice(0, 7)
  const fresh = leads.filter((l) => l.leadDate >= since && l.leadDate <= until).sort((a, b) => b.leadDate.localeCompare(a.leadDate))
  const calls = leads
    .filter((l) => l.callDate && l.callDate >= today && l.callDate <= day(today, 6) && l.stage !== 'Lost')
    .sort((a, b) => a.callDate!.localeCompare(b.callDate!))
  const nudge = needsFollowUp(leads, updates, today)
  const payments = leads.flatMap((l) => l.payments.map((p) => ({ date: p.date, amount: Number(p.amount) || 0, rate: l.rate })))
  const sum = (ps: typeof payments) => ({
    count: ps.length,
    fees: ps.reduce((n, p) => n + p.amount, 0),
    bonus: ps.reduce((n, p) => n + (p.amount * p.rate) / 100, 0),
  })
  const week = sum(payments.filter((p) => p.date >= since && p.date <= until))
  const thisMonth = sum(payments.filter((p) => p.date.startsWith(month) && p.date <= today))
  const prevMonth = sum(payments.filter((p) => p.date.startsWith(lastMonth)))

  const freshItems = fresh.map((l) => ({ title: leadName(l), detail: join(l.type, l.location, l.source) }))
  const callItems = (full: boolean) =>
    calls.map((l) => ({ title: leadName(l), detail: join(label(l.callDate!), ...(full ? [l.type, l.location, l.sizeText] : [])), phone: l.phone || undefined }))
  const nudgeItems = nudge.map(({ lead, followUp }) => ({ title: leadName(lead), detail: followUp.reason, phone: lead.phone || undefined }))
  const marketing = [
    ...(ads.configured && ads.week ? [adsWeek(ads.week, ads.lastWeek)] : []),
    ...(email.configured ? [emailWeek(email.campaigns, now)] : []),
  ]
  const weekPaid = week.count ? `${money(week.fees)} from ${plural(week.count, 'payment')}` : 'nothing new'
  const monthLine = news(`This month so far: ${money(thisMonth.fees)}. All of last month: ${money(prevMonth.fees)}.`, thisMonth.fees > prevMonth.fees ? 'good' : 'neutral')

  const blocks: Block[] = []
  let stats: [string, string][]
  let intro: string
  let subject: string
  const counts = `${plural(fresh.length, 'new lead')}, ${plural(calls.length, 'call')} coming up` + (nudge.length ? `, ${nudge.length} to follow up` : '')

  const owing = stillOwed(leads)
  const owedLine = owing.length
    ? [news(`Still owed: ${money(owing.reduce((a, l) => a + owedOf(l), 0))} from ${plural(owing.length, 'client')}, most from ${leadName(owing[0])} (${money(owedOf(owing[0]))}).`)]
    : []

  const toCome = owing.reduce((a, l) => a + (owedOf(l) * l.rate) / 100, 0)
  const bonusToCome = owing.length && toCome > 0
    ? [news(`${money(toCome)} more to come once clients pay the ${money(owing.reduce((a, l) => a + owedOf(l), 0))} they still owe on their quotes.`)]
    : []

  const balance = bonusPaid === undefined ? null : bonusBalance(leads, bonusPaid)
  const balanceLine = (whose: string) =>
    balance ? [news(`${whose}: ${money(balance.owed)} (${money(balance.earned)} earned, ${money(balance.paid)} paid out).`, balance.owed > 0 ? 'neutral' : 'good')] : []

  if (role === 'owner') {
    intro = "Here are your calls for the week and how the money's looking."
    stats = [[String(calls.length), 'Calls this week'], [String(nudge.length), 'To follow up'], [money(week.fees), 'Paid last week'], [money(thisMonth.fees), 'This month']]
    blocks.push(
      { kind: 'list', title: 'Your calls this week', items: callItems(true), empty: 'None booked yet.' },
      { kind: 'list', title: 'Get back to', items: nudgeItems, empty: 'Nobody. All caught up.' },
      { kind: 'lines', title: 'Money', lines: [news(`Last week: ${weekPaid}.`, week.count ? 'good' : 'neutral'), monthLine, news(`Bonus earned: ${money(week.bonus)} last week, ${money(thisMonth.bonus)} this month so far.`), ...balanceLine('Bonus still to pay'), ...owedLine] },
      { kind: 'list', title: 'New leads', items: freshItems.map((i) => ({ ...i, detail: '' })), empty: 'None came in.', limit: 3 },
    )
    subject = `Your week: ${plural(calls.length, 'call')} coming up` + (nudge.length ? `, ${nudge.length} to get back to` : '') + `, ${money(week.fees)} paid last week`
  } else if (role === 'marketing') {
    const { converts, earns } = bySource(leads, today.slice(0, 4))
    const metaFees = leads.filter((l) => l.source === 'Meta lead ad').reduce((n, l) => n + paidTotal(l), 0)
    const sources = [
      ...(converts ? [news(`${converts.source} turns the most leads into paying clients this year (${Math.round((converts.paid / converts.leads) * 100)}%).`, 'good')] : []),
      ...(earns && earns.source !== converts?.source ? [news(`${earns.source} brought the most money this year: ${money(earns.fees)}.`)] : []),
      ...(ads.configured && ads.allTime.spend
        ? [news(`Meta ads have cost ${money(ads.allTime.spend)} so far, and those leads have paid ${money(metaFees)}.`, metaFees > ads.allTime.spend ? 'good' : 'neutral')]
        : []),
    ]
    intro = "Here's what came in last week and how the marketing did."
    stats = [[String(fresh.length), 'New leads'], [String(calls.length), 'Calls booked'], [money(week.bonus), 'Bonus last week'], [money(thisMonth.bonus), 'Bonus this month']]
    blocks.push(
      { kind: 'list', title: 'New leads', items: freshItems, empty: 'None came in.' },
      ...(marketing.length || sources.length ? [{ kind: 'lines' as const, title: 'Marketing', lines: [...marketing, ...sources] }] : []),
      { kind: 'lines', title: 'Your bonus', lines: [news(`${money(week.bonus)} for last week (clients paid ${weekPaid}).`, week.count ? 'good' : 'neutral'), news(`${money(thisMonth.bonus)} this month so far.`), ...balanceLine('Still to be paid to you'), ...bonusToCome] },
      { kind: 'lines', title: 'Calls and follow-ups', lines: [news(`${plural(calls.length, 'call')} booked this week, ${plural(nudge.length, 'lead')} waiting on a follow-up.`)] },
    )
    subject = `Your week: ${plural(fresh.length, 'new lead')}, ${money(week.bonus)} bonus last week`
  } else {
    intro = "Here's how last week went and what's coming up."
    stats = [[String(fresh.length), 'New leads'], [String(calls.length), 'Calls this week'], [String(nudge.length), 'To follow up'], [money(week.fees), 'Paid last week']]
    blocks.push(
      { kind: 'list', title: 'New leads', items: freshItems, empty: 'None came in.' },
      { kind: 'list', title: 'Calls this week', items: callItems(false), empty: 'None booked yet.' },
      { kind: 'list', title: 'Needs a follow-up', items: nudgeItems, empty: 'Nobody. All caught up.' },
      { kind: 'lines', title: 'Paid last week', lines: [news(week.count ? `${weekPaid} (bonus ${money(week.bonus)})` : 'Nothing new', week.count ? 'good' : 'neutral')] },
      ...(marketing.length ? [{ kind: 'lines' as const, title: 'Marketing', lines: marketing }] : []),
    )
    subject = `Your week: ${counts}`
  }

  const greeting = `Good morning, ${name}`
  const range = `${short(since)} to ${short(until)}`
  const shown = (b: Extract<Block, { kind: 'list' }>) => b.items.slice(0, b.limit ?? LIST)
  const hidden = (b: Extract<Block, { kind: 'list' }>) => b.items.length - shown(b).length

  const text = [
    `${greeting},`,
    '',
    `Week of ${range}. ${intro}`,
    ...blocks.flatMap((b) =>
      b.kind === 'list'
        ? [
            '',
            `${b.title.toUpperCase()}: ${b.items.length}`,
            ...(b.items.length ? shown(b).map((i) => `  • ${i.title}${join(i.detail, i.phone) ? ` — ${join(i.detail, i.phone)}` : ''}`) : [`  ${b.empty}`]),
            ...(hidden(b) ? [`  …and ${hidden(b)} more`] : []),
          ]
        : ['', b.title.toUpperCase(), ...b.lines.map((l) => `  • ${l.text}`)],
    ),
    '',
    `Open the tracker: ${appUrl}`,
    '',
  ].join('\n')

  const tone = (t: WeekNews['tone']) => (t === 'good' ? C.good : t === 'bad' ? C.bad : C.muted)
  const heading = (title: string, count?: number) =>
    `<tr><td style="padding:28px 32px 8px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.muted}">${esc(title)}${
      count === undefined ? '' : ` <span style="display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:${count ? C.navy : C.line};color:${count ? '#fff' : C.muted};letter-spacing:0">${count}</span>`
    }</td></tr>`
  const row = (inner: string, last: boolean) =>
    `<tr><td style="padding:10px 0;${last ? '' : `border-bottom:1px solid ${C.line};`}font-size:14px;line-height:1.45">${inner}</td></tr>`
  const table = (rows: string[]) => `<tr><td style="padding:0 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join('')}</table></td></tr>`
  const phone = (p: string) => `<a href="tel:${esc(p.replace(/[^\d+]/g, ''))}" style="color:${C.navy};font-weight:600;white-space:nowrap">${esc(p)}</a>`
  const item = (i: Item) => {
    const sub = [i.detail ? esc(i.detail) : '', i.phone ? phone(i.phone) : ''].filter(Boolean).join(' · ')
    return `<strong style="color:${C.navy}">${esc(i.title)}</strong>${sub ? `<br><span style="color:${C.muted}">${sub}</span>` : ''}`
  }
  const render = (b: Block) => {
    if (b.kind === 'lines') {
      const dot = (t: WeekNews['tone']) => `<span style="display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:999px;background:${tone(t)}"></span>`
      return heading(b.title) + table(b.lines.map((l, n) => row(`${dot(l.tone)}${esc(l.text)}`, n === b.lines.length - 1)))
    }
    const rows = b.items.length
      ? shown(b).map((i, n, all) => row(item(i), n === all.length - 1 && !hidden(b)))
      : [row(`<span style="color:${C.muted}">${esc(b.empty)}</span>`, true)]
    if (hidden(b)) rows.push(row(`<span style="color:${C.muted}">…and ${hidden(b)} more</span>`, true))
    return heading(b.title, b.items.length) + table(rows)
  }

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(greeting)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.navy}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border-radius:16px;overflow:hidden;border:1px solid ${C.line}">
<tr><td style="background:${C.navy};padding:32px;border-bottom:4px solid ${C.gold}">
<div style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.gold}">ts9designs · week of ${esc(range)}</div>
<h1 style="margin:10px 0 6px;font-size:28px;line-height:1.2;color:#fff">${esc(greeting)}</h1>
<div style="font-size:15px;line-height:1.5;color:#cbd2dc">${esc(intro)}</div>
</td></tr>
<tr><td style="padding:24px 24px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${stats
    .map(([n, l]) => `<td width="25%" valign="top" style="padding:0 4px"><div style="background:${C.page};border-radius:12px;padding:14px 6px;text-align:center"><div style="font-size:${n.length > 6 ? 16 : 20}px;font-weight:700;color:${C.navy};white-space:nowrap">${esc(n)}</div><div style="margin-top:2px;font-size:11px;color:${C.muted}">${esc(l)}</div></div></td>`)
    .join('')}</tr></table></td></tr>
${blocks.map(render).join('\n')}
<tr><td style="padding:32px"><a href="${esc(appUrl)}" style="display:inline-block;background:${C.navy};color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:10px">Open the tracker</a></td></tr>
</table>
<div style="max-width:600px;padding:16px 12px;font-size:12px;color:${C.muted};text-align:center">Sent every Monday morning by the TS9 lead tracker.</div>
</td></tr></table>
</body></html>`

  return { subject, text, html }
}
