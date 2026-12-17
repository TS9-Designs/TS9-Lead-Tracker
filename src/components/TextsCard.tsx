import { money, type Lead } from '../lib/leads'
import { FROM_TEXTS, MONTHS, textsSummary } from '../lib/texts'
import { useToday } from '../hooks/useToday'
import { Bone } from './Bone'
import { Change } from './Change'
import { Icon } from './Icon'
import { MARKETING } from './marketing'

const heading = 'm-0 flex items-center gap-2 text-body font-semibold'
const badge = <Icon name="sms" />
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00`).toLocaleDateString('en-US', { month: 'short' })
const sendsFrom = MARKETING.find((m) => m.icon === 'sms')?.href
const pct = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`

/**
 * How the leads that replied to a text are doing, from the tracker's own records: no SMS service is read.
 * Loading, empty or full, the card keeps one shape, so the dashboard below it doesn't move when leads arrive.
 */
export function TextsCard({ leads, loaded }: { leads: Lead[]; loaded: boolean }) {
  const today = useToday()
  const s = textsSummary(loaded ? leads : [], today)
  const none = !leads.some((l) => l.source === FROM_TEXTS)
  const top = Math.max(1, ...s.months.map((m) => m.leads))
  const num = (text: string) => (loaded ? text : <Bone className="h-[0.8em] w-10" />)
  const moved = s.thisMonth - s.lastMonthSoFar
  return (
    <section className="card" aria-busy={!loaded || undefined}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={heading}>{badge}Leads from texts</h2>
        {sendsFrom && <a href={sendsFrom} target="_blank" rel="noreferrer" className="text-caption text-muted hover:text-fg">Open Mailchimp SMS ↗</a>}
      </div>
      <div className="mt-4 grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-end">
        <dl className="m-0 grid grid-cols-2 gap-4">
          <div>
            <dd className="m-0 text-title font-semibold leading-none tabular-nums">{num(String(s.thisMonth))}</dd>
            <dt className="mt-1.5 text-caption text-muted">this month</dt>
            {/* Always takes its line, arrow or not. */}
            <dd className="m-0 mt-1 min-h-4">{loaded && (s.thisMonth > 0 || s.lastMonthSoFar > 0) && <Change by={moved} text={String(Math.abs(moved))} good="up" />}</dd>
          </div>
          <div>
            <dd className="m-0 text-title font-semibold leading-none tabular-nums">{num(s.share === null ? '—' : `${Math.round(s.share * 100)}%`)}</dd>
            <dt className="mt-1.5 text-caption text-muted">of this month’s leads</dt>
          </div>
        </dl>
        <figure className="m-0">
          <div
            role="img"
            aria-label={`Leads from texts each month: ${s.months.map((m) => `${monthName(m.month)} ${m.leads}`).join(', ')}`}
            className="flex h-16 items-end gap-2"
          >
            {s.months.map((m, i) => (
              <div key={m.month} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <div
                  className="rounded-t-[3px]"
                  style={{ height: `${(m.leads / top) * 100}%`, minHeight: m.leads ? 3 : 1, background: i === MONTHS - 1 && m.leads ? 'var(--step-6)' : m.leads ? 'var(--step-3)' : 'var(--line)' }}
                />
              </div>
            ))}
          </div>
          <figcaption aria-hidden="true" className="mt-1.5 flex gap-2 text-caption text-muted">
            {s.months.map((m) => <span key={m.month} className="min-w-0 flex-1 text-center">{monthName(m.month)}</span>)}
          </figcaption>
        </figure>
      </div>
      <p className="mb-0 mt-4 border-t border-line pt-4 text-caption tabular-nums text-muted">
        {!loaded ? (
          <Bone className="h-[1em] w-3/4" />
        ) : none ? (
          <>No leads from texts yet. When someone replies to a text, give their lead the source “{FROM_TEXTS}” and they show here.</>
        ) : (
          <>
            Last {MONTHS} months: {s.leads} {s.leads === 1 ? 'lead' : 'leads'}
            {s.leads > 0 && <> · {s.booked} booked a call ({pct(s.booked, s.leads)}) · {s.paid} paid · {money(s.fees)} in fees</>}.
            The arrow compares with the same days last month.
          </>
        )}
      </p>
    </section>
  )
}
