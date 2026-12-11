import type { ReactNode } from 'react'
import type { Section } from '../hooks/usePrefs'
import { money, needsFollowUp, summarize, todayStr, todayYM, type Lead, type ProgressEntry } from '../lib/leads'
import { capturedLabel, shortDate } from './LeadTable'
import { MailchimpPanel } from './MailchimpPanel'
import { MetaAdsPanel } from './MetaAdsPanel'
import { PhoneOverview } from './PhoneOverview'
import { useIsPhone } from '../hooks/useIsPhone'

interface Props {
  hidden?: Section[]
  leads: Lead[]
  updates: ProgressEntry[]
  onOpen: (lead: Lead) => void
  onAdd: () => void
  onSeeLeads: () => void
}

const card = 'min-w-0 rounded-card border border-line bg-surface p-4 sm:p-6'
const arrived = (l: Lead) => l.capturedAt ?? `${l.leadDate}T00:00`

function Stat({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return (
    <div className="bg-surface p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-2 text-2xl font-semibold tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted">{note}</div>
    </div>
  )
}

function Row({ title, detail, onClick }: { title: string; detail: string; onClick: () => void }) {
  return (
    <li className="border-t border-line">
      <button onClick={onClick} className="flex w-full cursor-pointer items-baseline justify-between gap-4 py-3 text-left text-[13px] hover:underline">
        <span className="truncate">{title || '(no name)'}</span>
        <span className="shrink-0 text-xs text-muted">{detail}</span>
      </button>
    </li>
  )
}

/** The first screen: this month at a glance, how the marketing is doing, and what is new or coming up. */
export function Overview({ hidden = [], leads, updates, onOpen, onAdd, onSeeLeads }: Props) {
  const phone = useIsPhone()
  const today = todayStr()
  const month = summarize(leads, todayYM())
  const fromMeta = month.leads.filter((l) => l.source === 'Meta lead ad').length
  const waiting = needsFollowUp(leads, updates, today)
  const calls = leads
    .filter((l) => l.callDate && l.callDate >= today && l.stage !== 'Lost')
    .sort((a, b) => a.callDate!.localeCompare(b.callDate!))
  const latest = [...leads].sort((a, b) => arrived(b).localeCompare(arrived(a))).slice(0, 5)

  if (phone) return <PhoneOverview hidden={hidden} leads={leads} updates={updates} onOpen={onOpen} onAdd={onAdd} onSeeLeads={onSeeLeads} />

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="m-0 text-lg font-semibold tracking-tight">The details</h2>
          <p className="mt-1 text-xs text-muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
        <button className="btn btn-primary !px-4 !py-2" onClick={onAdd}>Add lead</button>
      </header>

      {/* The 1px gap over a line-colored background draws the dividers, however the cells wrap. */}
      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line lg:grid-cols-4">
        <Stat label="New leads this month" value={month.leads.length} note={`${fromMeta} from Meta ads`} />
        <Stat label="To follow up" value={waiting.length} note="Gone quiet" />
        <Stat label="Calls coming up" value={calls.length} note="From today on" />
        <Stat label="Fees this month" value={money(month.fees)} note={`Bonus ${money(month.bonus)}`} />
      </section>

      {!hidden.includes('ads') && <MetaAdsPanel />}

      {!hidden.includes('email') && <MailchimpPanel />}

      <section className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-6">
        {!hidden.includes('latest') && (
          <div className={card}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="m-0 text-sm font-semibold">Latest leads</h2>
              <button className="cursor-pointer text-xs text-muted hover:text-fg" onClick={onSeeLeads}>View all</button>
            </div>
            {latest.length === 0 ? (
              <p className="m-0 text-[13px] text-muted">No leads yet.</p>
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
            <h2 className="m-0 mb-3 text-sm font-semibold">Calls coming up</h2>
            {calls.length === 0 ? (
              <p className="m-0 text-[13px] text-muted">No calls booked.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {calls.slice(0, 5).map((l) => (
                  <Row key={l.id} title={l.name} detail={l.callDate === today ? 'Today' : shortDate(l.callDate!)} onClick={() => onOpen(l)} />
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
