import { useContext, useState } from 'react'
import { useToday } from '../hooks/useToday'
import { activitySummary, describe, leadNameFor, person } from '../lib/history'
import { useHistory } from '../lib/historyContext'
import type { Lead } from '../lib/leads'
import { NamesContext } from '../lib/team'
import { PageHeader } from './PageHeader'

const PERIODS = [
  { id: 'today', label: 'Today', days: 0 },
  { id: 'week', label: 'This week', days: 7 },
  { id: 'month', label: 'This month', days: 30 },
] as const
type Period = (typeof PERIODS)[number]['id']

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const localDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA')
const chip = 'cursor-pointer rounded-full border px-3 py-1 text-small font-medium max-md:min-h-11 max-md:px-4'
const on = (yes: boolean) => (yes ? 'border-accent bg-accent text-bg' : 'border-line-strong text-fg hover:border-accent')

/** Everything that changed across all leads, so each person can catch up on what the others did. */
export function Activity({ leads, onOpen }: { leads: Lead[]; onOpen: (id: string) => void }) {
  const { history } = useHistory()
  const names = useContext(NamesContext)
  const today = useToday()
  const [period, setPeriod] = useState<Period>('week')
  const [who, setWho] = useState<string | null>(null)

  const days = PERIODS.find((p) => p.id === period)!.days
  const start = new Date(`${today}T00:00:00`)
  start.setDate(start.getDate() - days)
  const inPeriod = history.filter((e) => new Date(e.changedAt) >= start).sort((a, b) => b.changedAt.localeCompare(a.changedAt))
  const people = [...new Set(inPeriod.map((e) => person(e.changedBy, names)))]
  const shown = who && people.includes(who) ? inPeriod.filter((e) => person(e.changedBy, names) === who) : inPeriod
  const summary = activitySummary(shown, names)

  const yesterday = new Date(`${today}T12:00:00`)
  yesterday.setDate(yesterday.getDate() - 1)
  const dayLabel = (d: string) =>
    d === today ? 'Today' : d === yesterday.toLocaleDateString('en-CA') ? 'Yesterday' : new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
  const byDay = new Map<string, typeof shown>()
  for (const e of shown) byDay.set(localDay(e.changedAt), [...(byDay.get(localDay(e.changedAt)) ?? []), e])

  return (
    <>
      <PageHeader title="Activity" />

      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div role="group" aria-label="When" className="flex flex-wrap gap-1.5">
          {PERIODS.map((p) => (
            <button key={p.id} className={`${chip} ${on(period === p.id)}`} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        {people.length > 1 && (
          <div role="group" aria-label="Who" className="flex flex-wrap gap-1.5">
            <button className={`${chip} ${on(!who || !people.includes(who))}`} aria-pressed={!who || !people.includes(who)} onClick={() => setWho(null)}>
              Everyone
            </button>
            {people.map((p) => (
              <button key={p} className={`${chip} ${on(who === p)}`} aria-pressed={who === p} onClick={() => setWho(p)}>
                {p}
              </button>
            ))}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="m-0 text-body text-muted">Nothing changed {period === 'today' ? 'today' : `in the last ${days} days`}.</p>
      ) : (
        <>
          <section aria-label="Summary" className="mb-8 grid gap-1.5 rounded-card bg-soft px-5 py-4 ring-1 ring-line">
            {summary.map((s) => (
              <p key={s.who} className="m-0 text-body">
                <strong className="font-semibold">{s.who}</strong>
                {s.text.slice(s.who.length)}
              </p>
            ))}
          </section>

          {[...byDay].map(([d, entries]) => (
            <section key={d} aria-labelledby={`day-${d}`} className="mb-8">
              <h2 id={`day-${d}`} className="m-0 mb-1 border-b border-fg pb-2 text-small font-semibold">
                {dayLabel(d)} <span className="font-normal text-muted">· {entries.length}</span>
              </h2>
              <ul className="m-0 list-none p-0">
                {entries.map((e) => {
                  const name = leadNameFor(e, leads, history)
                  const here = leads.some((l) => l.id === e.leadId)
                  return (
                    <li key={e.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 border-b border-line py-3 text-small">
                      <span className="pt-px text-caption text-muted tabular-nums">{time(e.changedAt)}</span>
                      <div className="min-w-0">
                        {here ? (
                          <button className="cursor-pointer font-semibold text-fg hover:underline" onClick={() => onOpen(e.leadId)}>
                            {name}
                          </button>
                        ) : (
                          <span className="font-semibold text-muted">{name}</span>
                        )}
                        <div className="text-fg/80">{describe(e, names)}</div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  )
}
