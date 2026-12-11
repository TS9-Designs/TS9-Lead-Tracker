import { STAGES, money, type MonthSummary } from '../lib/leads'

function Stat({ k, v, n }: { k: string; v: string | number; n: string }) {
  return (
    <div className="py-3.5 pr-4">
      <div className="text-caption uppercase tracking-wider text-muted">{k}</div>
      <div className="mt-0.5 text-title font-semibold tabular-nums">{v}</div>
      <div className="text-caption text-muted">{n}</div>
    </div>
  )
}

export function Summary({ s, bars = true }: { s: MonthSummary; bars?: boolean }) {
  const counts = STAGES.map((st) => s.leads.filter((l) => l.stage === st).length)
  const max = Math.max(1, ...counts)
  return (
    <>
      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] border-y border-line">
        <Stat k="Leads in" v={s.leads.length} n={s.leads.length ? 'came in this month' : 'none yet'} />
        <Stat k="Big projects" v={s.big} n="over 3,000 sq ft" />
        <Stat k="Call booked or later" v={s.calls} n="of this month's leads" />
        <Stat k="Paid clients" v={s.clients} n="of this month's leads" />
        <Stat k="Fees paid" v={money(s.fees)} n="payments dated this month" />
        <Stat k="Bonus" v={money(s.bonus)} n="rate × fees paid" />
      </div>
      {bars && <div className="mt-5 grid gap-1.5" aria-label="Where this month's leads are now">
        {STAGES.map((st, i) => (
          <div key={st} className="grid grid-cols-[96px_1fr_28px] items-center gap-3 text-small sm:grid-cols-[120px_1fr_32px]">
            <span>{st}</span>
            <div className="h-1.5 overflow-hidden rounded-full bg-line">
              <i className="block h-full rounded-full bg-accent" style={{ width: `${(counts[i] / max) * 100}%` }} />
            </div>
            <span className="text-right tabular-nums text-muted">{counts[i]}</span>
          </div>
        ))}
      </div>}
    </>
  )
}
