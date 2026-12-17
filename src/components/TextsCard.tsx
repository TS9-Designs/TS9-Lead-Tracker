import { useState, type FormEvent } from 'react'
import { money, type Lead } from '../lib/leads'
import type { MailchimpSummary } from '../lib/mailchimp'
import { FROM_TEXTS, MONTHS, WEEKS, creditsLeft, sendWeeks, textsSummary, type SmsPlan } from '../lib/texts'
import { useSmsPlan } from '../hooks/useSmsPlan'
import { useSummary } from '../hooks/useSummary'
import { useToday } from '../hooks/useToday'
import { Bone } from './Bone'
import { Change } from './Change'
import { Icon } from './Icon'
import { Scheduled } from './Scheduled'
import { MARKETING } from './marketing'

const heading = 'm-0 flex items-center gap-2 text-body font-semibold'
const big = 'm-0 text-title font-semibold leading-none tabular-nums'
const label = 'mt-1.5 text-caption text-muted'
const link = 'cursor-pointer whitespace-nowrap border-0 bg-transparent p-0 text-caption text-muted underline hover:text-fg'
const sendsFrom = MARKETING.find((m) => m.icon === 'sms')?.href
const count = (n: number) => n.toLocaleString('en-US')
const pct = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`
const shortDay = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** The two numbers the plan needs, typed in once by anyone on the team. */
function PlanForm({ plan, onSave, onDone }: { plan: SmsPlan | null; onSave: (p: SmsPlan) => Promise<string | null>; onDone: () => void }) {
  const [credits, setCredits] = useState(plan ? String(plan.credits) : '')
  const [day, setDay] = useState(String(plan?.renewDay ?? 1))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const n = Number(credits.replace(/[,\s]/g, ''))
    if (!credits.trim() || !Number.isInteger(n) || n < 0) return setError('Enter the credits as a whole number.')
    setSaving(true)
    const failed = await onSave({ credits: n, renewDay: Number(day) })
    setSaving(false)
    if (failed) setError(failed)
    else onDone()
  }
  return (
    <form onSubmit={submit} aria-label="SMS plan" className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
      <label className="grid gap-1 text-caption text-muted">
        Credits each month
        <input className="field" inputMode="numeric" value={credits} onChange={(e) => setCredits(e.target.value)} autoFocus />
      </label>
      <label className="grid gap-1 text-caption text-muted">
        Renews on day
        <select className="field" value={day} onChange={(e) => setDay(e.target.value)}>
          {Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
        </select>
      </label>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save plan'}</button>
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
      </div>
      <p className="m-0 text-caption text-muted sm:col-span-3">
        Both are on Mailchimp’s SMS plan page. Credits left is an estimate: one credit for each text sent since the plan renewed.
      </p>
      {error && <p role="alert" className="m-0 text-caption text-danger sm:col-span-3">{error}</p>}
    </form>
  )
}

/**
 * How the texts are going: texts sent each week and the credits left, from Mailchimp, then how the leads
 * who replied are doing, from the tracker's own records.
 * Loading, unconnected or full, the card keeps one shape, so the dashboard below it doesn't move.
 */
export function TextsCard({ leads, loaded }: { leads: Lead[]; loaded: boolean }) {
  const today = useToday()
  const { data, updatedAt } = useSummary<MailchimpSummary>('/api/mailchimp-summary')
  const { plan, save } = useSmsPlan()
  const [editing, setEditing] = useState(false)

  const waiting = data === 'loading'
  const sends = typeof data === 'object' && data.configured ? (data.texts ?? null) : null
  const why =
    data === 'failed' ? 'Could not reach Mailchimp just now.'
    : typeof data === 'object' && !data.configured ? 'Add the Mailchimp API key in Netlify to see texts sent.'
    : typeof data === 'object' && !sends ? 'Mailchimp didn’t share the texts sent.'
    : null
  // Weeks count back from when Mailchimp answered.
  const weeks = sendWeeks(sends ?? [], new Date(updatedAt ?? 0))
  const week = weeks[WEEKS - 1]
  const moved = week.texts - weeks[WEEKS - 2].texts
  const top = Math.max(1, ...weeks.map((w) => w.texts))
  const known = typeof plan === 'object' ? plan : null
  const credits = sends && known ? creditsLeft(sends, known, today) : null
  const upcoming = typeof data === 'object' && data.configured ? (data.scheduledTexts ?? []) : []
  // Scheduled texts before the plan renews come out of this month's credits.
  const beforeRenewal = credits ? upcoming.filter((t) => new Date(t.sendAt).toLocaleDateString('en-CA') < credits.renews) : []
  const due = beforeRenewal.reduce((n, t) => n + t.recipients, 0)
  const lit = (text: string, ready: boolean) => (ready ? text : <Bone className="h-[0.8em] w-12" />)

  const s = textsSummary(loaded ? leads : [], today)
  const none = !leads.some((l) => l.source === FROM_TEXTS)

  return (
    <section className="card" aria-busy={waiting || !loaded || plan === 'loading' || undefined}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={heading}><Icon name="sms" />Texts</h2>
        {sendsFrom && <a href={sendsFrom} target="_blank" rel="noreferrer" className="text-caption text-muted hover:text-fg">Open Mailchimp SMS ↗</a>}
      </div>
      <div className="mt-4 grid gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-end">
        <dl className="m-0 grid grid-cols-2 gap-4">
          <div>
            <dd className={big}>{lit(sends ? count(week.texts) : '—', !waiting)}</dd>
            <dt className={label}>texts sent this week</dt>
            {/* These lines always take their space, so the card is the same height with or without them. */}
            <dd className="m-0 mt-1 flex min-h-4 flex-wrap items-center gap-x-2 text-caption text-muted">
              {sends && (
                <>
                  <span>in {week.sends} {week.sends === 1 ? 'send' : 'sends'}</span>
                  {(week.texts > 0 || moved !== 0) && <Change by={moved} text={count(Math.abs(moved))} />}
                </>
              )}
            </dd>
          </div>
          <div>
            <dd className={big}>{lit(credits && known ? `~${count(credits.left)}` : '—', !waiting && plan !== 'loading')}</dd>
            <dt className={label}>{credits && known ? `credits left of ${count(known.credits)}` : 'credits left'}</dt>
            <dd className="m-0 mt-1 min-h-4 text-caption text-muted">
              {credits && known ? (
                <>
                  <span className="mb-1 block h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
                    <span className="block h-full rounded-full bg-fg" style={{ width: `${known.credits ? (credits.left / known.credits) * 100 : 0}%` }} />
                  </span>
                  <span className="whitespace-nowrap">Renews {shortDay(credits.renews)}</span> · <button type="button" className={link} onClick={() => setEditing(true)}>Edit plan</button>
                </>
              ) : plan === 'missing' ? (
                'The plan can’t be saved yet.'
              ) : sends && plan === null ? (
                <button type="button" className={link} onClick={() => setEditing(true)}>Set your plan</button>
              ) : null}
            </dd>
          </div>
        </dl>
        <figure className="m-0">
          <div
            role="img"
            aria-label={sends ? `Texts sent each week, oldest first: ${weeks.map((w) => `week from ${shortDay(w.from)}, ${w.texts}`).join('; ')}` : 'Texts sent each week: not available'}
            className="flex h-16 items-end gap-2"
          >
            {weeks.map((w, i) => (
              <div key={w.from} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                <div
                  className="rounded-t-[3px]"
                  style={{ height: `${(w.texts / top) * 100}%`, minHeight: w.texts ? 3 : 1, background: i === WEEKS - 1 && w.texts ? 'var(--step-6)' : w.texts ? 'var(--step-3)' : 'var(--line)' }}
                />
              </div>
            ))}
          </div>
          <figcaption className="mt-1.5 flex min-h-4 justify-between gap-2 text-caption text-muted">
            {why ? (
              <span>{why}</span>
            ) : (
              !waiting && (
                <>
                  <span aria-hidden="true">{shortDay(weeks[0].from)}</span>
                  <span aria-hidden="true">this week</span>
                </>
              )
            )}
          </figcaption>
        </figure>
      </div>
      <Scheduled
        what="texts"
        sends={upcoming}
        unit={['text', 'texts']}
        note={
          credits && due
            ? `about ${count(Math.max(0, credits.left - due))} credits left once ${beforeRenewal.length === upcoming.length ? 'these go out' : `those before ${shortDay(credits.renews)} go out`}`
            : undefined
        }
      />
      {editing && plan !== 'loading' && plan !== 'missing' && <PlanForm plan={plan} onSave={save} onDone={() => setEditing(false)} />}
      <p className="mb-0 mt-4 border-t border-line pt-4 text-caption tabular-nums text-muted">
        {!loaded ? (
          <Bone className="h-[1em] w-3/4" />
        ) : none ? (
          <>No leads from texts yet. When someone replies to a text, give their lead the source “{FROM_TEXTS}” and they show here.</>
        ) : (
          <>
            Leads from texts, last {MONTHS} months: {s.leads}
            {s.leads > 0 && <> · {s.booked} booked a call ({pct(s.booked, s.leads)}) · {s.paid} paid · {money(s.fees)} in fees</>}.
          </>
        )}
      </p>
    </section>
  )
}
