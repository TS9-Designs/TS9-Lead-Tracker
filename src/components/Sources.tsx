import { money, type Lead } from '../lib/leads'
import { bySource } from '../lib/sources'

const grid = 'grid grid-cols-[minmax(0,1fr)_48px_64px_84px] items-center gap-x-3 md:grid-cols-[minmax(0,1fr)_70px_70px_120px_100px_100px] md:gap-x-5'
const num = 'text-right tabular-nums'
const pct = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`

/** For one year's leads: which sources bring people who go on to pay, and how much. */
export function Sources({ leads, year }: { leads: Lead[]; year: string }) {
  const { rows, converts, earns } = bySource(leads, year)
  if (!rows.length) return null
  const top = Math.max(...rows.map((r) => r.paid / r.leads))

  return (
    <section className="mt-14" aria-labelledby="sources-title">
      <h2 id="sources-title" className="m-0 text-heading font-semibold">Where paying clients come from</h2>
      {(converts || earns) && (
        <p className="mb-0 mt-2 max-w-[760px] text-lead text-muted">
          {converts && (
            <>
              <span className="font-semibold text-fg">{converts.source}</span> turns the most leads into paying clients ({pct(converts.paid, converts.leads)}).{' '}
            </>
          )}
          {earns && (
            <>
              {earns === converts ? 'It also' : <span className="font-semibold text-fg">{earns.source}</span>}{' '}
              brought the most money: {money(earns.fees)}.
            </>
          )}
        </p>
      )}

      <div className={`mt-6 border-b border-fg pb-2.5 text-caption text-muted ${grid}`} aria-hidden="true">
        <span>Source</span>
        <span className={num}>Leads</span>
        <span className={num}>Paid</span>
        <span className={`hidden md:block`}>Share that paid</span>
        <span className={num}>Fees</span>
        <span className={`hidden md:block ${num}`}>Per lead</span>
      </div>
      <ul className="m-0 list-none p-0">
        {rows.map((r) => (
          <li key={r.source} className={`border-b border-line py-3 text-body ${grid}`}>
            <span className="truncate font-semibold">{r.source}</span>
            <span className={num}><span className="sr-only">Leads </span>{r.leads}</span>
            <span className={num}>
              <span className="sr-only">Paid </span>{r.paid}
              <span className="ml-1 text-caption text-muted md:hidden">{pct(r.paid, r.leads)}</span>
            </span>
            <span className="hidden items-center gap-2 md:flex">
              <span aria-hidden="true" className="h-2 rounded-full bg-[var(--step-4)]" style={{ width: top ? `${((r.paid / r.leads) / top) * 70}%` : 0, minWidth: r.paid ? 4 : 0 }} />
              <span className="text-small tabular-nums"><span className="sr-only">Share that paid </span>{pct(r.paid, r.leads)}</span>
            </span>
            <span className={`font-semibold ${num}`}><span className="sr-only">Fees </span>{money(r.fees)}</span>
            <span className={`hidden text-muted md:block ${num}`}><span className="sr-only">Per lead </span>{money(r.fees / r.leads)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-caption text-muted">
        Counts the leads that came in during {year} and everything they have paid so far, whenever they paid it. A source needs 3 leads before its share is called out.
      </p>
    </section>
  )
}
