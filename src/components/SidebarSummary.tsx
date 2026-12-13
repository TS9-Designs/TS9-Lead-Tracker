import { money, summarize, todayStr, todayYM, type Lead } from '../lib/leads'
import { useRoleOf } from '../lib/team'
import { shortDate } from '../lib/dates'

interface Props {
  leads: Lead[]
  me: string | null
  onOpen: (lead: Lead) => void
}

/** The next booked call and this month at a glance. */
export function SidebarSummary({ leads, me, onOpen }: Props) {
  const today = todayStr()
  const owner = useRoleOf()(me) === 'owner'
  const next = leads
    .filter((l) => l.stage === 'Call booked' && l.callDate && l.callDate >= today)
    .sort((a, b) => a.callDate!.localeCompare(b.callDate!))[0]
  const month = summarize(leads, todayYM())
  const rows: [string, string | number][] = [
    ['New leads', month.leads.length],
    ['Calls booked', month.calls],
    ['Paid', month.clients],
    owner ? ['Money in', money(month.fees)] : ['Your bonus', money(month.bonus)],
  ]

  return (
    <div className="px-2.5 text-caption">
      <div className="border-t border-line pt-4">
        <div className="text-caption text-muted">Next call</div>
        {next ? (
          <button className="mt-1.5 block w-full cursor-pointer text-left hover:underline" onClick={() => onOpen(next)}>
            <span className="block truncate text-body font-semibold">{next.name || '(no name)'}</span>
            <span className="text-muted">{next.callDate === today ? 'Today' : shortDate(next.callDate!)}</span>
          </button>
        ) : (
          <div className="mt-1.5 text-muted">None booked</div>
        )}
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <div className="mb-1 text-caption text-muted">This month</div>
        <dl className="m-0">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between py-1.5">
              <dt className="text-muted">{label}</dt>
              <dd className="m-0 font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
