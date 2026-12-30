import { useId, useState, type ReactNode } from 'react'
import { bonusBalance, totalPaid } from '../lib/bonus'
import { dayLabel } from '../lib/dates'
import { money, todayStr, type Lead } from '../lib/leads'
import { useBonusRights } from '../hooks/useBonusRights'
import { usePayouts } from '../hooks/usePayouts'
import { Link } from './Link'

type PayoutsApi = ReturnType<typeof usePayouts>

/** Earned on payments so far, paid out, and still to pay. */
export function BonusFigures({ earned, paid, owed }: { earned: number; paid: number; owed: number }) {
  const figure = (label: string, value: number, tone = '') => (
    <div className="min-w-0">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className={`m-0 mt-0.5 text-heading font-semibold tabular-nums ${tone}`}>{money(value)}</dd>
    </div>
  )
  return (
    <dl className="m-0 grid grid-cols-3 gap-3 border-t border-line pt-3">
      {figure('Earned', earned)}
      {figure('Paid out', paid)}
      {figure('Still to pay', owed, owed > 0 ? 'text-accent' : 'text-good')}
    </dl>
  )
}

interface PayoutsProps {
  api: PayoutsApi
  /** A new payout starts with what is still to pay. */
  owed: number
  title: string
  /** The smaller title, for the phone's plain card. */
  small?: boolean
  className: string
  /** Shown under the title, before the payouts. */
  children?: ReactNode
  /** How many payouts to list; all of them when left out. */
  limit?: number
  footer?: ReactNode
}

/** The payouts made so far, with a way to record one and to remove one. */
export function PayoutsSection({ api, owed, title, small = false, className, children, limit, footer }: PayoutsProps) {
  const { payouts, loaded, error, record, remove } = api
  const { canRecord, canRemove, recordedBy } = useBonusRights()
  const titleId = useId()

  const [form, setForm] = useState<{ amount: string; date: string; note: string } | null>(null)
  const [busy, setBusy] = useState(false)
  // Removing takes a second press, so a stray tap doesn't wipe a payout.
  const [armed, setArmed] = useState<string | null>(null)
  async function save() {
    const amount = Number(form?.amount)
    if (!form || !(amount > 0) || busy) return
    setBusy(true)
    if (await record(Math.round(amount * 100) / 100, form.date || todayStr(), form.note)) setForm(null)
    setBusy(false)
  }

  return (
    // min-w-0 here and one shrinkable column below, so a long payout note is cut short instead of widening the page.
    <section className={`min-w-0 ${className}`} aria-labelledby={titleId}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id={titleId} className={`m-0 font-semibold ${small ? 'text-small' : 'text-body'}`}>{title}</h2>
        {canRecord && !form && (
          <button className="tap cursor-pointer text-caption font-medium text-accent hover:underline" onClick={() => setForm({ amount: owed ? String(owed) : '', date: todayStr(), note: '' })}>
            Record a payout
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3">
        {children}

        {form && (
          <form
            className="grid gap-2 rounded-card border border-line-strong p-3"
            aria-label="Record a payout"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1 text-caption text-muted">
                Amount
                <input className="field text-fg" type="number" min={0.01} step={0.01} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </label>
              <label className="grid gap-1 text-caption text-muted">
                Paid on
                <input className="field text-fg" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </label>
            </div>
            <label className="grid gap-1 text-caption text-muted">
              Note
              <input className="field text-fg" maxLength={200} placeholder="Optional, e.g. November bonus" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn btn-primary" disabled={busy || !(Number(form.amount) > 0)}>Save payout</button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="m-0 text-small text-danger">{error}</p>}

        {loaded && payouts.length === 0 ? (
          <p className="m-0 text-small text-muted">
            {canRecord ? 'No payouts recorded yet. If some was paid before, record it as one payout so the balance is right.' : 'No payouts recorded yet.'}
          </p>
        ) : (
          <ul className="m-0 list-none p-0" aria-label="Payouts">
            {(limit ? payouts.slice(0, limit) : payouts).map((p) => {
              const by = recordedBy(p)
              return (
                <li key={p.id} className="flex items-baseline justify-between gap-3 border-t border-line py-2.5 text-small max-md:py-3.5">
                  <span className="min-w-0">
                    <span className="block truncate">
                      <span className="font-medium tabular-nums">{money(p.amount)}</span>
                      <span className="text-muted"> · {dayLabel(p.paidOn)}{p.note ? ` · ${p.note}` : ''}</span>
                    </span>
                    {by && <span className="mt-0.5 block text-caption text-muted">Recorded by {by}</span>}
                  </span>
                  {canRemove(p) && (
                    <button
                      className={`tap shrink-0 cursor-pointer text-caption hover:text-danger ${armed === p.id ? 'font-medium text-danger' : 'text-muted'}`}
                      aria-label={armed === p.id ? `Yes, remove the ${money(p.amount)} payout` : `Remove the ${money(p.amount)} payout from ${dayLabel(p.paidOn)}`}
                      onBlur={() => setArmed(null)}
                      onClick={() => (armed === p.id ? (setArmed(null), void remove(p.id)) : setArmed(p.id))}
                    >
                      {armed === p.id ? 'Yes, remove' : 'Remove'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {footer}
      </div>
    </section>
  )
}

/** Marketing's bonus on Home: the figures and the latest payouts, with a link to the Bonus page. */
export function BonusCard({ leads, plain = false }: { leads: Lead[]; plain?: boolean }) {
  const api = usePayouts()
  const balance = bonusBalance(leads, totalPaid(api.payouts))
  const { title } = useBonusRights()
  return (
    <PayoutsSection
      api={api}
      owed={balance.owed}
      title={title}
      small={plain}
      className={plain ? '' : 'card'}
      limit={5}
      footer={
        <Link href="/bonus" className="inline-flex min-h-11 items-center justify-self-start text-small font-medium text-accent no-underline hover:underline md:min-h-0">
          See each client's bonus<span aria-hidden="true">&nbsp;→</span>
        </Link>
      }
    >
      <BonusFigures {...balance} />
    </PayoutsSection>
  )
}
