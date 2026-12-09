import { useState } from 'react'
import { PAID_STAGES, money, monthLabel, ym, type Lead, type MonthSummary, type ProgressEntry } from '../lib/leads'
import { NADIF, PEOPLE, attentionFor, firstName, openRequests, type LeadRequest } from '../lib/requests'

interface Props {
  month: string
  leads: Lead[] // every lead, any month
  summary: MonthSummary
  updates: ProgressEntry[]
  requests: LeadRequest[]
  me: string | null
  onOpen: (leadId: string) => void
}

const block = 'min-w-0 border-b border-line px-[18px] py-4 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0'
const label = 'text-[11px] uppercase tracking-[0.08em] text-muted'
const big = 'mt-1.5 text-[30px] font-semibold leading-[1.1] tabular-nums'

/** Three plain answers: what needs this person, what is in progress, and the money. Switch person to see the other side. */
export function Dashboard({ month, leads, summary, updates, requests, me, onOpen }: Props) {
  const [picked, setPicked] = useState<string | null>(null)
  const person = picked ?? (me && PEOPLE.includes(me) ? me : PEOPLE[0])
  const mine = attentionFor(person, leads, updates, requests)
  const open = summary.leads.filter((l) => !PAID_STAGES.includes(l.stage) && l.stage !== 'Lost')
  const count = (...s: Lead['stage'][]) => open.filter((l) => s.includes(l.stage)).length
  const started = summary.leads.filter((l) => PAID_STAGES.includes(l.stage))
  const noAmount = leads.filter((l) => PAID_STAGES.includes(l.stage) && l.payments.every((p) => !p.amount)).length
  const quotes = leads.filter((l) => l.stage === 'Proposal sent').length
  const received = leads.flatMap((l) => l.payments).filter((p) => ym(p.date) === month && p.amount > 0).length
  const isNadif = person === NADIF
  const shown = mine.slice(0, 4)
  const waiting = openRequests(requests).filter((r) => r.to === person).length

  return (
    <div className="mt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-muted">Showing {firstName(person)}'s view</div>
        <div className="flex gap-1.5" role="group" aria-label="Whose view">
          {PEOPLE.map((p) => (
            <button
              key={p}
              aria-pressed={p === person}
              onClick={() => setPicked(p)}
              className="cursor-pointer rounded-card border border-line px-3 py-1 text-xs text-muted aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent"
            >
              {firstName(p)}
            </button>
          ))}
        </div>
      </div>
      <div className="grid rounded-card border border-line bg-surface sm:grid-cols-3">
        <div className={block}>
          <div className={label}>{isNadif ? `Waiting on ${firstName(person)}` : `Needs ${firstName(person)} today`}</div>
          <div className={big}>{mine.length}</div>
          <div className="text-[12.5px] text-muted">{mine.length === 0 ? 'Nothing waiting' : waiting ? `${waiting} ${waiting === 1 ? 'request' : 'requests'} included` : 'leads and tasks'}</div>
          <ul className="mt-2.5 grid gap-1.5 text-[13px]">
            {shown.map((it) => (
              <li key={`${it.leadId}-${it.kind}-${it.text}`}>
                <button className="flex w-full cursor-pointer items-baseline justify-between gap-2 text-left hover:text-accent" onClick={() => onOpen(it.leadId)}>
                  <span className="truncate">{it.name || '(no name)'}</span>
                  <span className="shrink-0 text-right text-warn">{it.kind === 'follow-up' ? `${it.days} ${it.days === 1 ? 'day' : 'days'} quiet` : it.kind === 'payment' ? 'add amount' : 'asked you'}</span>
                </button>
                <div className="truncate text-xs text-muted" title={it.text}>{it.text}</div>
              </li>
            ))}
            {mine.length > shown.length && <li className="text-xs text-muted">and {mine.length - shown.length} more below</li>}
          </ul>
        </div>

        <div className={block}>
          <div className={label}>{isNadif ? 'Projects running' : 'In progress'}</div>
          <div className={big}>{isNadif ? started.length : open.length}</div>
          <div className="text-[12.5px] text-muted">{isNadif ? "paid or started, this month's leads" : "open leads, this month's"}</div>
          <ul className="mt-2.5 grid gap-1.5 text-[13px]">
            {isNadif ? (
              started.length === 0 ? <li className="text-muted">None yet</li> : started.slice(0, 4).map((l) => (
                <li key={l.id} className="flex justify-between gap-2"><span className="truncate">{l.name}</span><span className="shrink-0 text-muted">{l.payments.length ? money(l.payments.reduce((a, p) => a + p.amount, 0)) : 'no amount'}</span></li>
              ))
            ) : (
              <>
                <li className="flex justify-between"><span>New or contacted</span><span className="tabular-nums">{count('New lead', 'Contacted')}</span></li>
                <li className="flex justify-between"><span>Call booked</span><span className="tabular-nums">{count('Call booked')}</span></li>
                <li className="flex justify-between"><span>Proposal sent</span><span className="tabular-nums">{count('Proposal sent')}</span></li>
              </>
            )}
          </ul>
        </div>

        <div className={block}>
          <div className={label}>{isNadif ? 'Money in' : 'Your bonus'}, {monthLabel(month)}</div>
          <div className={big}>{money(isNadif ? summary.fees : summary.bonus)}</div>
          {isNadif ? (
            <div className="mt-2.5 grid gap-1 text-[13px] text-muted">
              <div className="flex justify-between"><span>Payments logged</span><span className="tabular-nums">{received}</span></div>
              <div className="flex justify-between"><span>Started, no amount</span><span className="tabular-nums">{noAmount}</span></div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold text-fg"><span>Quotes out</span><span className="tabular-nums">{quotes}</span></div>
            </div>
          ) : (
            <div className="mt-2.5 grid gap-1 text-[13px] text-muted">
              <div className="flex justify-between"><span>Fees received</span><span className="tabular-nums">{money(summary.fees)}</span></div>
              <div className="flex justify-between"><span>Bonus on those fees</span><span className="tabular-nums">{summary.fees ? `${Math.round((summary.bonus / summary.fees) * 1000) / 10}%` : 'rate per lead'}</span></div>
              <div className="flex justify-between border-t border-line pt-1 font-semibold text-fg"><span>Bonus</span><span className="tabular-nums">{money(summary.bonus)}</span></div>
              {noAmount > 0 && <div className="pt-1 text-xs">{noAmount} started {noAmount === 1 ? 'client has' : 'clients have'} no payment logged yet.</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
