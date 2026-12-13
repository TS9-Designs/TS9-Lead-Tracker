import { money } from '../../src/lib/leads'

export interface PaymentNews {
  name: string
  role: 'owner' | 'marketing' | null
  sender: string
  lead: string
  amount: number
  total: number
  rate: number
  appUrl: string
}

const C = { navy: '#0f172a', gold: '#d5a80f', page: '#f4f5f7', muted: '#5f6877', good: '#1f6f43' }
const FONT = "'Montserrat', 'Helvetica Neue', Helvetica, Arial, sans-serif"
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const CHEERS = [
  'Somebody pop the confetti.',
  'Money in the bank.',
  'That is what we like to see.',
  'Another one. Keep them coming.',
  'Treat yourself to a good coffee today.',
]

/** A short, cheerful email telling one person a client has just paid. */
export function paymentEmail(p: PaymentNews): { subject: string; text: string; html: string } {
  const amount = money(p.amount)
  const cheer = CHEERS[Math.round(p.amount) % CHEERS.length]
  const bonus = p.role === 'marketing' && p.rate > 0 ? money((p.amount * p.rate) / 100) : ''
  const subject = `💸 ${p.lead} just paid ${amount}`
  const lines = [
    `${p.sender} logged it in the tracker.`,
    p.total > p.amount ? `They have paid ${money(p.total)} so far.` : '',
    bonus ? `Your bonus from this payment: ${bonus} (${p.rate}%).` : '',
  ].filter(Boolean)
  const text = [`Cha-ching, ${p.name}! 🎉`, '', `${p.lead} just paid ${amount}. ${cheer}`, '', ...lines, '', `Open the tracker: ${p.appUrl}`, ''].join('\n')
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.page};font-family:${FONT};color:${C.navy}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:${C.navy};border-bottom:4px solid ${C.gold};padding:32px;text-align:center">
<div style="font-size:44px;line-height:1">🎉💸🎉</div>
<h1 style="margin:14px 0 0;font-size:26px;line-height:1.2;color:#fff">Cha-ching, ${esc(p.name)}!</h1>
</td></tr>
<tr><td style="padding:32px 32px 8px;text-align:center">
<div style="font-size:15px;color:${C.muted}">${esc(p.lead)} just paid</div>
<div style="margin:6px 0 4px;font-size:48px;font-weight:800;letter-spacing:-.02em;color:${C.good}">${esc(amount)}</div>
<div style="font-size:15px;color:${C.navy}">${esc(cheer)}</div>
</td></tr>
<tr><td style="padding:16px 32px 0">${lines
    .map((l) => `<div style="margin-top:8px;padding:12px 14px;background:${C.page};border-radius:10px;font-size:14px;line-height:1.5">${esc(l)}</div>`)
    .join('')}</td></tr>
<tr><td style="padding:28px 32px 32px;text-align:center"><a href="${esc(p.appUrl)}" style="display:inline-block;background:${C.navy};color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:10px">Open the tracker</a></td></tr>
</table>
</td></tr></table>
</body></html>`
  return { subject, text, html }
}
