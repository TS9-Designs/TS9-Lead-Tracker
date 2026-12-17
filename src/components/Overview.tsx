import type { ReactNode } from 'react'
import type { Section } from '../hooks/usePrefs'
import { money, needsFollowUp, owedOf, paidTotal, stillOwed, summarize, type Lead, type ProgressEntry } from '../lib/leads'
import { capturedLabel, longDate, shortDate } from '../lib/dates'
import { useToday } from '../hooks/useToday'
import { MailchimpPanel } from './MailchimpPanel'
import { MetaAdsPanel } from './MetaAdsPanel'
import { TextsCard } from './TextsCard'
import { WeeklyMarketing } from './WeeklyMarketing'
import { PhoneOverview } from './PhoneOverview'
import { useIsPhone } from '../hooks/useIsPhone'
import { Bone } from './Bone'
import { BonusCard } from './BonusCard'

interface Props {
  /** False while leads are loading: the layout shows, with grey stand-ins for the numbers and lists. */
  loaded: boolean
  hidden?: Section[]
  leads: Lead[]
  updates: ProgressEntry[]
  onOpen: (lead: Lead) => void
  onAdd: () => void
  onSeeLeads: () => void
}

const card = 'card'
const arrived = (l: Lead) => l.capturedAt ?? `${l.leadDate}T00:00`

function Stat({ label, value, note }: { label: string; value: ReactNode; note: ReactNode }) {
  return (
    <div className="bg-surface p-4">
      <div className="text-caption text-muted">{label}</div>
      <div className="mt-2 text-title font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-caption text-muted">{note}</div>
    </div>
  )
}

/** Five grey lines the height of the rows they stand in for. */
const RowBones = ({ className }: { className: string }) => (
  <ul aria-hidden="true" className="m-0 list-none p-0">
    {[44, 60, 36, 52, 40].map((w, i) => (
      <li key={i} className={`flex justify-between gap-4 border-line ${className}`}>
        <Bone className="h-3.5" style={{ width: `${w}%` }} />
        <Bone className="h-3.5 w-14" />
      </li>
    ))}
  </ul>
)

function Row({ title, detail, onClick }: { title: string; detail: string; onClick: () => void }) {
  return (
    <li className="border-t border-line">
      <button onClick={onClick} className="flex w-full cursor-pointer items-baseline justify-between gap-4 py-3 text-left text-small hover:underline">
        <span className="truncate">{title || '(no name)'}</span>
        <span className="shrink-0 text-caption text-muted">{detail}</span>
      </button>
    </li>
  )
}

/** The first screen: this month at a glance, how the marketing is doing, and what is new or coming up. */
export function Overview({ loaded, hidden = [], leads, updates, onOpen, onAdd, onSeeLeads }: Props) {
  const phone = useIsPhone()
  const today = useToday()
  const month = summarize(leads, today.slice(0, 7))
  const fromMeta = month.leads.filter((l) => l.source === 'Meta lead ad').length
  const waiting = needsFollowUp(leads, updates, today)
  const calls = leads
    .filter((l) => l.callDate && l.callDate >= today && l.stage !== 'Lost')
    .sort((a, b) => a.callDate!.localeCompare(b.callDate!))
  const latest = [...leads].sort((a, b) => arrived(b).localeCompare(arrived(a))).slice(0, 5)
  const owing = stillOwed(leads)
  const owedTotal = owing.reduce((a, l) => a + owedOf(l), 0)

  const num = (n: ReactNode) => (loaded ? n : <Bone className="h-[0.8em] w-12" />)
  const say = (text: string) => (loaded ? text : <Bone className="h-[0.9em] w-24" />)

  if (phone && !loaded)
    return (
      <div aria-busy="true" aria-label="Loading" className="grid gap-8 px-2">
        <div className="text-title leading-[1.4]"><Bone className="h-[0.9em] w-4/5" /></div>
        <Bone className="h-[100px] w-full" />
        <RowBones className="border-b py-[19px]" />
      </div>
    )
  if (phone) return <PhoneOverview hidden={hidden} leads={leads} updates={updates} onOpen={onOpen} onAdd={onAdd} onSeeLeads={onSeeLeads} />

  return (
    <div className="grid gap-6" aria-busy={!loaded || undefined}>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="m-0 text-heading font-semibold tracking-tight">The details</h2>
          <p className="mt-1 text-caption text-muted">{longDate(today)}</p>
        </div>
        <button className="btn btn-primary" onClick={onAdd}>Add lead</button>
      </header>

      <WeeklyMarketing ads={!hidden.includes('ads')} email={!hidden.includes('email')} />

      {/* The 1px gap over a line-colored background draws the dividers, however the cells wrap. */}
      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
        <Stat label="New leads this month" value={num(month.leads.length)} note={say(`${fromMeta} from Meta ads`)} />
        <Stat label="To follow up" value={num(waiting.length)} note="Gone quiet" />
        <Stat label="Calls coming up" value={num(calls.length)} note="From today on" />
        <Stat label="Fees this month" value={num(money(month.fees))} note={say(`Bonus ${money(month.bonus)}`)} />
      </section>

      {!hidden.includes('ads') && <MetaAdsPanel />}

      {!hidden.includes('email') && <MailchimpPanel />}

      {!hidden.includes('texts') && <TextsCard leads={leads} loaded={loaded} />}

      <section className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-6">
        {!hidden.includes('latest') && (
          <div className={card}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="m-0 text-body font-semibold">Latest leads</h2>
              <button className="cursor-pointer text-caption text-muted hover:text-fg" onClick={onSeeLeads}>View all</button>
            </div>
            {!loaded ? (
              <RowBones className="border-t py-[15px]" />
            ) : latest.length === 0 ? (
              <p className="m-0 text-small text-muted">No leads yet.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {latest.map((l) => (
                  <Row key={l.id} title={l.name} detail={l.capturedAt ? capturedLabel(l.capturedAt) : shortDate(l.leadDate)} onClick={() => onOpen(l)} />
                ))}
              </ul>
            )}
          </div>
        )}
        {!hidden.includes('calls') && (
          <div className={card}>
            <h2 className="m-0 mb-3 text-body font-semibold">Calls coming up</h2>
            {!loaded ? (
              <RowBones className="border-t py-[15px]" />
            ) : calls.length === 0 ? (
              <p className="m-0 text-small text-muted">No calls booked.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {calls.slice(0, 5).map((l) => (
                  <Row key={l.id} title={l.name} detail={l.callDate === today ? 'Today' : shortDate(l.callDate!)} onClick={() => onOpen(l)} />
                ))}
              </ul>
            )}
          </div>
        )}
        <div className={card}>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="m-0 text-body font-semibold">Still owed</h2>
            {loaded && owing.length > 0 && <span className="text-small font-semibold tabular-nums">{money(owedTotal)}</span>}
          </div>
          {!loaded ? (
            <RowBones className="border-t py-[15px]" />
          ) : owing.length === 0 ? (
            <p className="m-0 text-small text-muted">Nobody owes anything. Add the price quoted on a lead to track what is still to come.</p>
          ) : (
            <ul className="m-0 list-none p-0" aria-label="Clients who still owe">
              {owing.slice(0, 5).map((l) => (
                <Row key={l.id} title={l.name} detail={`${money(owedOf(l))} of ${money(l.quote ?? paidTotal(l))}`} onClick={() => onOpen(l)} />
              ))}
            </ul>
          )}
        </div>
        <BonusCard leads={leads} />
      </section>
    </div>
  )
}
