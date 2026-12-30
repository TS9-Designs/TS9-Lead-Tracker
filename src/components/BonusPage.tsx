import { useId, useState } from 'react'
import { bonusBalance, bonusClients, lastPaid, totalPaid } from '../lib/bonus'
import { dayLabel } from '../lib/dates'
import { bonusOf, forwardTo, money, paidTotal, todayStr, type Lead } from '../lib/leads'
import { useBonusRights } from '../hooks/useBonusRights'
import { usePayouts } from '../hooks/usePayouts'
import { BonusFigures, PayoutsSection } from './BonusCard'
import { RowBones } from './Bone'
import { PageHeader } from './PageHeader'

type OnUpdate = (id: string, patch: Partial<Lead>) => void

interface Props {
  loaded: boolean
  leads: Lead[]
  onUpdate: OnUpdate
  onOpen: (id: string) => void
}

// Client, then paid (on a phone, under the name), rate and bonus.
const grid = 'grid grid-cols-[minmax(0,1fr)_4.5rem_5rem] items-center gap-x-3 md:grid-cols-[minmax(0,1fr)_6.5rem_5.5rem_6rem] md:gap-x-5'
const num = 'text-right tabular-nums'

/**
 * The bonus in full: what it comes to, the clients it came from and the payouts made. Either of you can change a
 * client's rate or add a payment here, the same as in the lead.
 */
export function BonusPage({ loaded, leads, onUpdate, onOpen }: Props) {
  const api = usePayouts()
  const balance = bonusBalance(leads, totalPaid(api.payouts))
  const { title } = useBonusRights()
  const titleId = useId()

  if (!loaded)
    return (
      <section aria-busy="true" aria-label="Loading">
        <PageHeader title="Bonus" />
        <div className="card">
          <RowBones className="border-t py-[15px]" />
        </div>
      </section>
    )

  return (
    <section>
      <PageHeader title="Bonus" />
      {/* On a computer the clients take the left; the figures and payouts stack on the right. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_1fr] lg:items-start">
        <section className="card lg:col-start-2 lg:row-start-1" aria-labelledby={titleId}>
          <h2 id={titleId} className="m-0 mb-3 text-body font-semibold">{title}</h2>
          <BonusFigures {...balance} />
        </section>
        <Clients leads={leads} onUpdate={onUpdate} onOpen={onOpen} className="lg:col-start-1 lg:row-span-2 lg:row-start-1" />
        <PayoutsSection api={api} owed={balance.owed} title="Payouts" className="card lg:col-start-2 lg:row-start-2" />
      </div>
    </section>
  )
}

/** Each client the bonus came from: fees paid, the rate, and the bonus that makes. */
function Clients({ leads, onUpdate, onOpen, className }: { leads: Lead[]; onUpdate: OnUpdate; onOpen: (id: string) => void; className: string }) {
  const clients = bonusClients(leads)
  const [adding, setAdding] = useState(false)
  const fees = clients.reduce((a, l) => a + paidTotal(l), 0)
  const bonus = clients.reduce((a, l) => a + bonusOf(l), 0)
  const titleId = useId()

  return (
    <section className={`card ${className}`} aria-labelledby={titleId}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="m-0 text-body font-semibold">Clients</h2>
        {!adding && (clients.length > 0 || leads.some((l) => l.stage !== 'Lost')) && (
          <button className="tap cursor-pointer text-caption font-medium text-accent hover:underline" onClick={() => setAdding(true)}>
            Add a payment
          </button>
        )}
      </div>
      <p className="m-0 mt-1 text-caption text-muted">Each client's bonus is their rate times the fees they have paid.</p>

      {adding && <AddPayment leads={leads} clients={clients} onUpdate={onUpdate} onDone={() => setAdding(false)} />}

      {clients.length === 0 ? (
        <p className="m-0 mt-4 text-small text-muted">No client has paid yet. When one does, add the payment here or in their lead and the bonus works itself out.</p>
      ) : (
        <>
          <div className={`mt-4 border-b border-line pb-2 text-caption text-muted ${grid}`} aria-hidden="true">
            <span>Client</span>
            <span className={`hidden md:block ${num}`}>Paid</span>
            <span className={num}>Rate</span>
            <span className={num}>Bonus</span>
          </div>
          <ul className="m-0 list-none p-0" aria-label="Clients">
            {clients.map((l) => {
              const last = lastPaid(l)
              return (
                <li key={l.id} className={`relative border-b border-line py-2.5 text-small ${grid}`}>
                  <span className="min-w-0">
                    {/* Stretched over the whole row, so anywhere on it but the rate opens the lead. */}
                    <button className="block max-w-full cursor-pointer truncate text-left font-medium text-fg after:absolute after:inset-0 hover:underline" onClick={() => onOpen(l.id)}>
                      {l.name}
                    </button>
                    <span className="block truncate text-caption text-muted">
                      {last ? (
                        <>
                          <span className="md:hidden">{money(paidTotal(l))} paid · </span>
                          <span className="hidden md:inline">Last paid </span>
                          {dayLabel(last)}
                        </>
                      ) : (
                        'No payment yet'
                      )}
                    </span>
                  </span>
                  <span className={`hidden md:block ${num}`}><span className="sr-only">Paid </span>{money(paidTotal(l))}</span>
                  <Rate lead={l} onUpdate={onUpdate} />
                  <span className={`font-semibold ${num}`}><span className="sr-only">Bonus </span>{money(bonusOf(l))}</span>
                </li>
              )
            })}
          </ul>
          <div className={`py-3 text-small font-semibold ${grid}`}>
            <span className="min-w-0">
              Total
              <span className="block text-caption font-normal text-muted md:hidden">{money(fees)} paid</span>
            </span>
            <span className={`hidden md:block ${num}`}><span className="sr-only">Paid </span>{money(fees)}</span>
            <span />
            <span className={num}><span className="sr-only">Bonus </span>{money(bonus)}</span>
          </div>
        </>
      )}
    </section>
  )
}

/** The bonus rate, saved when you leave the field or press Enter. Blank or out of range puts the old one back. */
function Rate({ lead, onUpdate }: { lead: Lead; onUpdate: OnUpdate }) {
  return (
    <span className="relative z-10 flex items-center justify-end gap-1">
      <input
        key={lead.rate}
        className="field w-14 px-1.5 text-right tabular-nums"
        type="number"
        inputMode="decimal"
        min={0}
        max={100}
        step={0.5}
        aria-label={`Bonus rate for ${lead.name}`}
        defaultValue={lead.rate}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={(e) => {
          const r = Number(e.target.value)
          if (e.target.value === '' || !(r >= 0 && r <= 100)) e.target.value = String(lead.rate)
          else if (r !== lead.rate) onUpdate(lead.id, { rate: r })
        }}
      />
      <span className="text-muted" aria-hidden="true">%</span>
    </span>
  )
}

/** A client's payment, added to their lead. A lead that hadn't paid before moves to Paid / started. */
function AddPayment({ leads, clients, onUpdate, onDone }: { leads: Lead[]; clients: Lead[]; onUpdate: OnUpdate; onDone: () => void }) {
  const others = leads.filter((l) => l.stage !== 'Lost' && !clients.includes(l)).sort((a, b) => a.name.localeCompare(b.name))
  const [form, setForm] = useState({ id: (clients[0] ?? others[0])?.id ?? '', date: todayStr(), amount: '' })
  const lead = leads.find((l) => l.id === form.id)
  const moves = lead ? forwardTo(lead, 'Paid / started') : null
  const amount = Math.round(Number(form.amount) * 100) / 100

  return (
    <form
      className="mt-4 grid gap-2 rounded-card border border-line-strong p-3"
      aria-label="Add a payment"
      onSubmit={(e) => {
        e.preventDefault()
        if (!lead || !(amount > 0) || !form.date) return
        onUpdate(lead.id, { payments: [...lead.payments, { date: form.date, amount }], ...moves })
        onDone()
      }}
    >
      <label className="grid gap-1 text-caption text-muted">
        Client
        <select className="field text-fg" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })}>
          {clients.length > 0 && (
            <optgroup label="Clients">
              {clients.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </optgroup>
          )}
          {others.length > 0 && (
            <optgroup label="Other leads">
              {others.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </optgroup>
          )}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1 text-caption text-muted">
          Paid on
          <input className="field text-fg" type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </label>
        <label className="grid gap-1 text-caption text-muted">
          Amount
          <input className="field text-fg" type="number" inputMode="decimal" min={0.01} step={0.01} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </label>
      </div>
      {moves && lead && <p className="m-0 text-caption text-muted">Saving moves {lead.name} to Paid / started.</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onDone}>Cancel</button>
        <button className="btn btn-primary" disabled={!lead || !(amount > 0)}>Save payment</button>
      </div>
    </form>
  )
}
