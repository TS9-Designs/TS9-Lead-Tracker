import { useContext, useState } from 'react'
import { bonusBalance, totalPaid } from '../lib/bonus'
import { shortDate } from '../lib/dates'
import { money, todayStr, type Lead } from '../lib/leads'
import { useRequests } from '../lib/requestsContext'
import { MembersContext, useNameOf, useRoleOf } from '../lib/team'
import { usePayouts } from '../hooks/usePayouts'

/**
 * Marketing's bonus: earned on payments so far, paid out by the owner, and still to pay. The owner records a payout
 * when they make one and the person earning the bonus when they get one. Each can remove their own; the owner, any.
 */
export function BonusCard({ leads, plain = false }: { leads: Lead[]; plain?: boolean }) {
  const { me } = useRequests()
  const roleOf = useRoleOf()
  const role = roleOf(me)
  const nameOf = useNameOf()
  const members = useContext(MembersContext)
  const earner = members.find((m) => m.role === 'marketing')?.email
  const { payouts, loaded, error, record, remove } = usePayouts()
  const { earned, paid, owed } = bonusBalance(leads, totalPaid(payouts))
  const owner = role === 'owner'
  const canRecord = owner || role === 'marketing'
  const mine = (email: string) => !!me && email.toLowerCase() === me.toLowerCase()
  const title = role === 'marketing' ? 'Your bonus' : earner ? `${nameOf(earner)}'s bonus` : 'Bonus'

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

  const figure = (label: string, value: number, tone = '') => (
    <div className="min-w-0">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className={`m-0 mt-0.5 text-heading font-semibold tabular-nums ${tone}`}>{money(value)}</dd>
    </div>
  )

  return (
    // min-w-0, so a long payout note is cut short instead of widening the page.
    <section className={plain ? 'min-w-0' : 'card min-w-0'} aria-labelledby="bonus-title">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="bonus-title" className={`m-0 font-semibold ${plain ? 'text-small' : 'text-body'}`}>{title}</h2>
        {canRecord && !form && (
          <button className="cursor-pointer text-caption font-medium text-accent hover:underline" onClick={() => setForm({ amount: owed ? String(owed) : '', date: todayStr(), note: '' })}>
            Record a payout
          </button>
        )}
      </div>
      <dl className="m-0 grid grid-cols-3 gap-3 border-t border-line pt-3">
        {figure('Earned', earned)}
        {figure('Paid out', paid)}
        {figure('Still to pay', owed, owed > 0 ? 'text-accent' : 'text-good')}
      </dl>

      {form && (
        <form
          className="mt-4 grid gap-2 rounded-card border border-line-strong p-3"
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
      {error && <p role="alert" className="m-0 mt-3 text-small text-danger">{error}</p>}

      {loaded && payouts.length === 0 ? (
        <p className="m-0 mt-3 text-small text-muted">
          {canRecord ? 'No payouts recorded yet. If some was paid before, record it as one payout so the balance is right.' : 'No payouts recorded yet.'}
        </p>
      ) : (
        <ul className="m-0 mt-3 list-none p-0" aria-label="Payouts">
          {payouts.slice(0, 5).map((p) => {
            // Shown only for payouts the owner didn't record, so nobody records the same one twice.
            const by = roleOf(p.paidBy) === 'owner' ? '' : mine(p.paidBy) ? 'you' : nameOf(p.paidBy)
            return (
              <li key={p.id} className="flex items-baseline justify-between gap-3 border-t border-line py-2.5 text-small">
                <span className="min-w-0">
                  <span className="block truncate">
                    <span className="font-medium tabular-nums">{money(p.amount)}</span>
                    <span className="text-muted"> · {shortDate(p.paidOn)}{p.note ? ` · ${p.note}` : ''}</span>
                  </span>
                  {by && <span className="mt-0.5 block text-caption text-muted">Recorded by {by}</span>}
                </span>
                {(owner || mine(p.paidBy)) && (
                  <button
                    className={`shrink-0 cursor-pointer text-caption hover:text-danger ${armed === p.id ? 'font-medium text-danger' : 'text-muted'}`}
                    aria-label={armed === p.id ? `Yes, remove the ${money(p.amount)} payout` : `Remove the ${money(p.amount)} payout from ${shortDate(p.paidOn)}`}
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
    </section>
  )
}
