import { useState } from 'react'
import { money, todayYM, type Lead } from '../lib/leads'
import { summarizeYear, yearsWithData } from '../lib/years'
import { Bone } from './Bone'
import { PageHeader } from './PageHeader'
import { Sources } from './Sources'

const monthName = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleString('en-US', { month: 'long' })

const grid = 'grid grid-cols-[minmax(0,1fr)_56px_48px_84px] items-center gap-x-3 md:grid-cols-[130px_minmax(0,1fr)_70px_70px_100px_90px] md:gap-x-5'
const num = 'text-right tabular-nums'

/** A year in one sentence, then a line for each month. Pick a month to see its leads. */
export function AllMonths({ loaded, leads, onPick }: { loaded: boolean; leads: Lead[]; onPick: (m: string) => void }) {
  const years = yearsWithData(leads)
  const [picked, setPicked] = useState<string | null>(null)
  if (!loaded)
    return (
      <section aria-busy="true" aria-label="Loading">
        <PageHeader title="Months" />
        <div className="max-w-[760px] text-title leading-snug md:text-display md:leading-snug">
          <Bone className="h-[0.8em] w-full" />
          <Bone className="h-[0.8em] w-1/2" />
        </div>
        <div className="mt-9 border-b border-fg pb-2.5 text-caption">&nbsp;</div>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="flex items-center justify-between gap-6 border-b border-line py-3 text-body">
            <Bone className="h-[1em] w-24" />
            <Bone className="h-[1em] w-16" />
          </div>
        ))}
      </section>
    )
  if (!years.length)
    return (
      <section>
        <PageHeader title="Months" />
        <p className="py-7 text-center text-muted">No leads yet. Add the first one on the Leads page.</p>
      </section>
    )

  const now = todayYM()
  const year = picked ?? (years.includes(now.slice(0, 4)) ? now.slice(0, 4) : years[years.length - 1])
  const { rows, total, best } = summarizeYear(leads, year)
  const top = Math.max(1, ...rows.map((r) => r.s.leads.length))
  const strong = 'font-semibold'

  return (
    <section>
      <PageHeader
        title="Months"
        actions={
          years.length > 1 && (
            <div className="flex gap-5 text-small" role="group" aria-label="Year">
              {years.map((y) => (
                <button key={y} aria-pressed={y === year} onClick={() => setPicked(y)} className="cursor-pointer border-b-2 border-transparent pb-1 text-muted hover:text-fg max-md:min-w-11 max-md:pt-5 aria-pressed:border-fg aria-pressed:font-semibold aria-pressed:text-fg">
                  {y}
                </button>
              ))}
            </div>
          )
        }
      />

      <p className="m-0 max-w-[760px] text-title font-light leading-snug tracking-tight md:text-display md:leading-snug">
        <span className={strong}>{total.leads} {total.leads === 1 ? 'lead' : 'leads'}</span>{' '}
        {year === now.slice(0, 4) ? 'this year' : `in ${year}`} and <span className={strong}>{money(total.fees)}</span> in fees.
        {best && <span className="block">{monthName(best.month)} {total.fees ? 'was your best month.' : 'brought the most leads.'}</span>}
      </p>

      <div className={`mt-9 border-b border-fg pb-2.5 text-caption text-muted ${grid}`} aria-hidden="true">
        <span>Month</span>
        <span className="text-right md:text-left"><span className="md:hidden">Leads</span><span className="hidden md:inline">New leads</span></span>
        <span className={`hidden md:block ${num}`}>Calls</span>
        <span className={num}>Paid</span>
        <span className={num}>Fees</span>
        <span className={`hidden md:block ${num}`}>Bonus</span>
      </div>
      <ul className="m-0 list-none p-0">
        {rows.map(({ month, s }) => (
          <li key={month} className="border-b border-line">
            <button onClick={() => onPick(month)} className={`w-full cursor-pointer py-3 text-left text-body hover:bg-soft ${grid}`}>
              <span className="truncate font-semibold">{monthName(month)}</span>
              <span className="flex items-center justify-end gap-3 md:justify-start">
                {/* The bar shrinks to leave room for its number. */}
                <span aria-hidden="true" className="hidden h-2 rounded-full md:block" style={{ width: `${(s.leads.length / top) * 80}%`, background: month === now ? 'var(--step-5)' : 'var(--step-3)' }} />
                <span className="text-small tabular-nums"><span className="sr-only">New leads </span>{s.leads.length}</span>
              </span>
              <span className={`hidden md:block ${num}`}><span className="sr-only">Calls </span>{s.calls}</span>
              <span className={num}><span className="sr-only">Paid </span>{s.clients}</span>
              <span className={`font-semibold ${num}`}><span className="sr-only">Fees </span>{money(s.fees)}</span>
              <span className={`hidden text-muted md:block ${num}`}><span className="sr-only">Bonus </span>{money(s.bonus)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className={`border-b-2 border-fg py-4 text-body font-semibold ${grid}`}>
        <span>{year}</span>
        <span className="text-right tabular-nums md:text-left">{total.leads}<span className="hidden md:inline"> {total.leads === 1 ? 'lead' : 'leads'}</span></span>
        <span className={`hidden md:block ${num}`}>{total.calls}</span>
        <span className={num}>{total.paid}</span>
        <span className={num}>{money(total.fees)}</span>
        <span className={`hidden md:block ${num}`}>{money(total.bonus)}</span>
      </div>
      <p className="mt-3 text-caption text-muted">Leads, calls and paid count by the month the lead came in. Fees and bonus count by the month the payment was made.</p>

      <Sources leads={leads} year={year} />
    </section>
  )
}
