import { useSummary } from '../hooks/useSummary'
import { money } from '../lib/leads'
import type { AdPeriod, MetaAdsSummary } from '../lib/metaAds'
import { Badge } from './Icon'

// Meta's blue along the top marks this card as theirs.
const card = 'min-w-0 rounded-card border border-line border-t-4 border-t-[#0866ff] bg-surface p-4'
const heading = 'm-0 flex items-center gap-2 text-[15px] font-semibold'
const badge = <Badge name="ad" brand="meta" size="md" />
const count = (n: number) => n.toLocaleString('en-US')
const perLead = (p: AdPeriod) => (p.leads ? money(p.spend / p.leads) : '—')

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dd className="m-0 text-[26px] font-semibold leading-none tabular-nums">{value}</dd>
      <dt className="mt-1.5 text-xs text-muted">{label}</dt>
    </div>
  )
}

/** Ad spend and what each lead costs, read live from Meta. */
export function MetaAdsPanel() {
  const data = useSummary<MetaAdsSummary>('/api/meta-ads-summary')
  const note = (text: string) => (
    <section className={card}>
      <h2 className={heading}>{badge}Meta ads</h2>
      <p className="mt-2 text-[13px] text-muted">{text}</p>
    </section>
  )
  if (data === 'loading') return note('Loading from Meta…')
  if (data === 'failed') return note('Could not reach Meta just now. Reload to try again.')
  if (!data.configured) return note('Not connected yet. Add the Meta access token in Netlify to see ad spend and cost per lead here.')

  const { month, allTime } = data
  return (
    <section className={card}>
      <h2 className={heading}>{badge}Meta ads this month</h2>
      <dl className="mb-0 mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Figure label="spent" value={money(month.spend)} />
        <Figure label="leads" value={count(month.leads)} />
        <Figure label="cost per lead" value={perLead(month)} />
        <Figure label="people reached" value={count(month.reach)} />
      </dl>
      <p className="mb-0 mt-3 border-t border-line pt-3 text-xs tabular-nums text-muted">
        All time: {money(allTime.spend)} spent · {count(allTime.leads)} leads · {perLead(allTime)} per lead
      </p>
    </section>
  )
}
