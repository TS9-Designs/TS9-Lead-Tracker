import type { ReactNode } from 'react'
import { useSummary } from '../hooks/useSummary'
import { money } from '../lib/leads'
import type { AdPeriod, MetaAdsSummary } from '../lib/metaAds'
import { Icon } from './Icon'
import { Change } from './Change'
import { UpdatedAgo } from './UpdatedAgo'
import { Bone } from './Bone'

const card = 'min-w-0 rounded-card border border-line bg-surface p-4 sm:p-6'
const heading = 'm-0 flex items-center gap-2 text-sm font-semibold'
const badge = <Icon name="meta" />
const count = (n: number) => n.toLocaleString('en-US')
const perLead = (p: AdPeriod) => (p.leads ? money(p.spend / p.leads) : '—')

/** Percent change against last month, or nothing when there is nothing to compare with. */
function change(now: number, before: number, good?: 'up' | 'down') {
  if (!before || !now) return null
  const by = Math.round(((now - before) / before) * 100)
  return <Change by={by} text={`${Math.abs(by)}%`} good={good} />
}

function Figure({ label, value, trend }: { label: string; value: string; trend: ReactNode }) {
  return (
    <div>
      <dd className="m-0 text-2xl font-semibold leading-none tabular-nums">{value}</dd>
      <dt className="mt-1.5 text-xs text-muted">{label}</dt>
      {trend && <dd className="m-0 mt-1">{trend}</dd>}
    </div>
  )
}

/** Ad spend and what each lead costs, read live from Meta. */
export function MetaAdsPanel() {
  const { data, updatedAt } = useSummary<MetaAdsSummary>('/api/meta-ads-summary')
  const note = (text: string) => (
    <section className={card}>
      <h2 className={heading}>{badge}Meta ads</h2>
      <p className="mt-2 text-[13px] text-muted">{text}</p>
    </section>
  )
  if (data === 'loading')
    // The finished card's shape, so the page below does not jump when Meta answers.
    return (
      <section className={card} aria-busy="true" aria-label="Meta ads, loading">
        <h2 className={heading}>{badge}Meta ads this month</h2>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {['spent', 'leads', 'cost per lead', 'people reached'].map((label) => (
            <div key={label}>
              <div className="text-2xl leading-none"><Bone className="h-[0.9em] w-20" /></div>
              <div className="mt-1.5 text-xs text-muted">{label}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 border-t border-line pt-4 text-xs"><Bone className="h-[1em] w-3/4" /></div>
      </section>
    )
  if (data === 'failed') return note('Could not reach Meta just now. Reload to try again.')
  if (!data.configured) return note('Not connected yet. Add the Meta access token in Netlify to see ad spend and cost per lead here.')

  const { month, previous, allTime } = data
  const cost = (p: AdPeriod) => (p.leads ? p.spend / p.leads : 0)
  return (
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={heading}>{badge}Meta ads this month</h2>
        <UpdatedAgo at={updatedAt} />
      </div>
      <dl className="mb-0 mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Figure label="spent" value={money(month.spend)} trend={change(month.spend, previous.spend)} />
        <Figure label="leads" value={count(month.leads)} trend={change(month.leads, previous.leads, 'up')} />
        <Figure label="cost per lead" value={perLead(month)} trend={change(cost(month), cost(previous), 'down')} />
        <Figure label="people reached" value={count(month.reach)} trend={change(month.reach, previous.reach, 'up')} />
      </dl>
      <p className="mb-0 mt-4 border-t border-line pt-4 text-xs tabular-nums text-muted">
        Arrows compare with the same days last month. All time: {money(allTime.spend)} spent · {count(allTime.leads)} leads · {perLead(allTime)} per lead
      </p>
    </section>
  )
}
