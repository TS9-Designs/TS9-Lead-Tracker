import { money } from '../../src/lib/leads'
import type { Nudge } from './nudges'

const C = { navy: '#0f172a', gold: '#d5a80f', page: '#f4f5f7', muted: '#5f6877' }
const FONT = "'Montserrat', 'Helvetica Neue', Helvetica, Arial, sans-serif"
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const name = (n: Nudge) => n.lead.name.trim() || 'A client'

/** One line about a quiet proposal: how long, and the price if there is one. */
export function nudgeLine(n: Nudge): string {
  const price = n.lead.quote ? ` Quote: ${money(n.lead.quote)}.` : ''
  return n.step === 2
    ? `${n.days} days since the proposal and still nothing. Follow up, or mark it lost.${price}`
    : `Proposal sent, nothing for ${n.days} days. A quick check-in often gets it moving.${price}`
}

/** The phone alert for one quiet proposal. */
export const nudgeAlert = (n: Nudge) => ({
  title: n.step === 2 ? `📄 ${name(n)} is still quiet` : `📄 Follow up with ${name(n)}`,
  body: nudgeLine(n),
  url: `/?lead=${n.lead.id}`,
  tag: `nudge-${n.lead.id}-${n.step}`,
})

/** One email for one person, with each of their quiet proposals and a way to get in touch. */
export function nudgeEmail(person: string, nudges: Nudge[], appUrl: string): { subject: string; text: string; html: string } {
  const subject =
    nudges.length === 1 ? `📄 Time to follow up with ${name(nudges[0])}` : `📄 ${nudges.length} proposals waiting to hear back`
  const link = (n: Nudge) => `${appUrl}/?lead=${n.lead.id}`
  const text = [
    `Hi ${person},`,
    '',
    nudges.length === 1 ? 'A proposal has gone quiet:' : 'These proposals have gone quiet:',
    '',
    ...nudges.flatMap((n) => [
      `${name(n)}: ${nudgeLine(n)}`,
      ...(n.lead.phone ? [`  Call: ${n.lead.phone}`] : []),
      ...(n.lead.email ? [`  Email: ${n.lead.email}`] : []),
      `  Open: ${link(n)}`,
      '',
    ]),
  ].join('\n')
  const contact = (n: Nudge) =>
    [
      n.lead.phone && `<a href="tel:${esc(n.lead.phone.replace(/[^\d+]/g, ''))}" style="color:${C.navy};font-weight:700">Call ${esc(n.lead.phone)}</a>`,
      n.lead.email && `<a href="mailto:${esc(n.lead.email)}" style="color:${C.navy};font-weight:700">Email</a>`,
      `<a href="${esc(link(n))}" style="color:${C.navy};font-weight:700">Open in the tracker</a>`,
    ]
      .filter(Boolean)
      .join(' &nbsp;·&nbsp; ')
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.navy}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:${C.navy};border-bottom:4px solid ${C.gold};padding:28px 32px">
<h1 style="margin:0;font-size:22px;line-height:1.3;color:#fff">Hi ${esc(person)}, ${nudges.length === 1 ? 'a proposal has' : `${nudges.length} proposals have`} gone quiet</h1>
</td></tr>
<tr><td style="padding:16px 32px 32px">${nudges
    .map(
      (n) => `<div style="margin-top:12px;padding:14px 16px;background:${C.page};border-radius:10px">
<div style="font-size:16px;font-weight:700">${esc(name(n))}</div>
<div style="margin-top:4px;font-size:14px;line-height:1.5;color:${C.muted}">${esc(nudgeLine(n))}</div>
<div style="margin-top:10px;font-size:14px">${contact(n)}</div>
</div>`,
    )
    .join('')}</td></tr>
</table>
</td></tr></table>
</body></html>`
  return { subject, text, html }
}
