import { money } from '../../src/lib/leads'
import type { Call } from './calls'

const C = { navy: '#0f172a', gold: '#d5a80f', page: '#f4f5f7', muted: '#5f6877' }
const FONT = "'Montserrat', 'Helvetica Neue', Helvetica, Arial, sans-serif"
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const name = (c: Call) => c.lead.name.trim() || 'A client'
const when = (c: Call) => c.time ?? 'Time not set'

/** What the project is: "Kitchen remodel · 1,200 sq ft · Springfield". */
const project = (c: Call) => [c.lead.type, c.lead.sizeText, c.lead.location].map((s) => s?.trim()).filter(Boolean).join(' · ')

/** The lines under a call's name, as plain text. */
export function callDetails(c: Call): string[] {
  return [
    ...(project(c) ? [project(c)] : []),
    ...(c.theirNote ? [`They wrote: "${c.theirNote}"`] : []),
    ...(c.latest ? [`Latest: ${c.latest.body}`] : []),
    ...(c.lead.quote ? [`Quoted: ${money(c.lead.quote)}`] : []),
  ]
}

/** One phone alert for the day's calls. */
export function callsAlert(calls: Call[]) {
  const list = calls.map((c) => (c.time ? `${c.time} ${name(c)}` : name(c))).join(', ')
  return {
    title: calls.length === 1 ? `📞 Call with ${name(calls[0])} today` : `📞 ${calls.length} calls today`,
    body: calls.length === 1 ? [calls[0].time ? `At ${calls[0].time}.` : '', project(calls[0])].filter(Boolean).join(' ') || 'Open the lead to get ready.' : list,
    url: calls.length === 1 ? `/?lead=${calls[0].lead.id}` : '/',
    tag: `calls-${calls[0].lead.callDate}`,
  }
}

/** One email for one person, with everything to go into each of today's calls prepared. */
export function callsEmail(person: string, calls: Call[], appUrl: string): { subject: string; text: string; html: string } {
  const subject = calls.length === 1 ? `📞 Your call with ${name(calls[0])} today` : `📞 Your ${calls.length} calls today`
  const link = (c: Call) => `${appUrl}/?lead=${c.lead.id}`
  const text = [
    `Morning ${person},`,
    '',
    calls.length === 1 ? 'You have a call today:' : `You have ${calls.length} calls today:`,
    '',
    ...calls.flatMap((c) => [
      `${when(c)}: ${name(c)}`,
      ...callDetails(c).map((l) => `  ${l}`),
      ...(c.lead.phone ? [`  Call: ${c.lead.phone}`] : []),
      `  Open: ${link(c)}`,
      '',
    ]),
  ].join('\n')
  const contact = (c: Call) =>
    [
      c.lead.phone && `<a href="tel:${esc(c.lead.phone.replace(/[^\d+]/g, ''))}" style="color:${C.navy};font-weight:700">Call ${esc(c.lead.phone)}</a>`,
      `<a href="${esc(link(c))}" style="color:${C.navy};font-weight:700">Open in the tracker</a>`,
    ]
      .filter(Boolean)
      .join(' &nbsp;·&nbsp; ')
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.navy}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:${C.navy};border-bottom:4px solid ${C.gold};padding:28px 32px">
<h1 style="margin:0;font-size:22px;line-height:1.3;color:#fff">Morning ${esc(person)}, ${calls.length === 1 ? 'you have a call' : `you have ${calls.length} calls`} today</h1>
</td></tr>
<tr><td style="padding:16px 32px 32px">${calls
    .map(
      (c) => `<div style="margin-top:12px;padding:14px 16px;background:${C.page};border-radius:10px">
<div style="font-size:13px;font-weight:700;color:${C.muted}">${esc(when(c))}</div>
<div style="margin-top:2px;font-size:16px;font-weight:700">${esc(name(c))}</div>
${callDetails(c).map((l) => `<div style="margin-top:4px;font-size:14px;line-height:1.5;color:${C.muted}">${esc(l)}</div>`).join('\n')}
<div style="margin-top:10px;font-size:14px">${contact(c)}</div>
</div>`,
    )
    .join('')}</td></tr>
</table>
</td></tr></table>
</body></html>`
  return { subject, text, html }
}
