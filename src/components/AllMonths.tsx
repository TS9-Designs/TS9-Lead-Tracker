import { money, monthLabel, monthsWithData, summarize, type Lead } from '../lib/leads'

export function AllMonths({ leads, onPick }: { leads: Lead[]; onPick: (m: string) => void }) {
  const months = monthsWithData(leads).reverse()
  if (!months.length) return <p className="px-4 py-7 text-center text-muted">No leads yet. Switch to Month and add the first one.</p>
  const rows = months.map((m) => ({ m, s: summarize(leads, m) }))
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0)
  const th = 'whitespace-nowrap px-3 py-2.5 text-right font-medium'
  const td = 'px-3 py-2 text-right tabular-nums'
  return (
    <section className="mt-9">
      <h2 className="text-[15px] font-semibold">Month by month</h2>
      <div className="mb-2 text-xs text-muted">Leads, calls and clients count by the month the lead came in. Fees and bonus count by the month the payment was made.</div>
      <div className="overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className="border-b border-line text-xs text-muted">
              <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium">Month</th>
              {['Leads', 'Big', 'Call booked or later', 'Paid clients', 'Fees paid', 'Bonus'].map((h) => <th key={h} className={th}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ m, s }) => (
              <tr key={m} className="border-b border-line">
                <td className="px-3 py-2 font-medium">
                  <button className="cursor-pointer hover:text-accent" onClick={() => onPick(m)}>{monthLabel(m)}</button>
                </td>
                <td className={td}>{s.leads.length}</td>
                <td className={td}>{s.big}</td>
                <td className={td}>{s.calls}</td>
                <td className={td}>{s.clients}</td>
                <td className={td}>{money(s.fees)}</td>
                <td className={td}>{money(s.bonus)}</td>
              </tr>
            ))}
            <tr>
              <td className="px-3 py-2 font-medium">Total</td>
              <td className={td}>{sum((r) => r.s.leads.length)}</td>
              <td className={td}>{sum((r) => r.s.big)}</td>
              <td className={td}>{sum((r) => r.s.calls)}</td>
              <td className={td}>{sum((r) => r.s.clients)}</td>
              <td className={td}>{money(sum((r) => r.s.fees))}</td>
              <td className={td}>{money(sum((r) => r.s.bonus))}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}
