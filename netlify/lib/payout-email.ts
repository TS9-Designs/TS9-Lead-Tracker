import { money } from '../../src/lib/leads'

export interface PayoutNews {
  name: string
  sender: string
  amount: number
  note: string
  /** Bonus earned but not yet paid out, after this payout. */
  owed: number
  appUrl: string
}

const C = { navy: '#0f172a', gold: '#d5a80f', page: '#f4f5f7', muted: '#5f6877', good: '#1f6f43' }
const FONT = "'Montserrat', 'Helvetica Neue', Helvetica, Arial, sans-serif"
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** What is left to pay, in a sentence. */
export const owedLine = (owed: number) => (owed > 0 ? `${money(owed)} still to pay.` : 'You are all caught up.')

/** A short email telling the bonus earner that the owner has paid some of their bonus. */
export function payoutEmail(p: PayoutNews): { subject: string; text: string; html: string } {
  const amount = money(p.amount)
  const subject = `💰 ${p.sender} paid your bonus: ${amount}`
  const lines = [p.note ? `Note: ${p.note}` : '', owedLine(p.owed)].filter(Boolean)
  const link = `${p.appUrl}/bonus`
  const text = [`Nice one, ${p.name}! 🎉`, '', `${p.sender} paid ${amount} of your bonus and logged it in the tracker.`, '', ...lines, '', `See your bonus: ${link}`, ''].join('\n')
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.navy}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:${C.navy};border-bottom:4px solid ${C.gold};padding:32px;text-align:center">
<div style="font-size:44px;line-height:1">💰</div>
<h1 style="margin:14px 0 0;font-size:26px;line-height:1.2;color:#fff">Nice one, ${esc(p.name)}!</h1>
</td></tr>
<tr><td style="padding:32px 32px 8px;text-align:center">
<div style="font-size:15px;color:${C.muted}">${esc(p.sender)} paid your bonus</div>
<div style="margin:6px 0 4px;font-size:48px;font-weight:800;letter-spacing:-.02em;color:${C.good}">${esc(amount)}</div>
</td></tr>
<tr><td style="padding:16px 32px 0">${lines
    .map((l) => `<div style="margin-top:8px;padding:12px 14px;background:${C.page};border-radius:10px;font-size:14px;line-height:1.5">${esc(l)}</div>`)
    .join('')}</td></tr>
<tr><td style="padding:28px 32px 32px;text-align:center"><a href="${esc(link)}" style="display:inline-block;background:${C.navy};color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:10px">See your bonus</a></td></tr>
</table>
</td></tr></table>
</body></html>`
  return { subject, text, html }
}
