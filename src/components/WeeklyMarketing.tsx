import { useSummary } from '../hooks/useSummary'
import type { MailchimpSummary } from '../lib/mailchimp'
import type { MetaAdsSummary } from '../lib/metaAds'
import { adsWeek, emailWeek, type WeekNews } from '../lib/weekly'
import { Bone } from './Bone'
import { Icon } from './Icon'

const dot = { good: 'bg-good', bad: 'bg-danger', neutral: 'bg-line-strong' }

function Line({ icon, label, news }: { icon: 'meta' | 'mailchimp'; label: string; news: WeekNews | 'loading' }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-line"><Icon name={icon} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-caption text-muted">
          {label}
          {news !== 'loading' && <span className={`size-1.5 rounded-full ${dot[news.tone]}`} aria-hidden="true" />}
        </div>
        <p className="m-0 text-small">{news === 'loading' ? <Bone className="h-[1em] w-4/5" /> : news.text}</p>
      </div>
    </li>
  )
}

/** A few words on how the ads and emails did this week against last week. Leaves out whatever is not connected. */
export function WeeklyMarketing({ ads: showAds = true, email: showEmail = true }: { ads?: boolean; email?: boolean }) {
  const ads = useSummary<MetaAdsSummary>('/api/meta-ads-summary').data
  const { data: email, updatedAt } = useSummary<MailchimpSummary>('/api/mailchimp-summary')

  // An older reply without the weekly figures counts as not connected.
  const adsNews = !showAds || ads === 'failed' || (ads !== 'loading' && (!ads.configured || !ads.week)) ? null
    : ads === 'loading' ? 'loading' : adsWeek(ads.week, ads.lastWeek)
  const emailNews = !showEmail || email === 'failed' || (email !== 'loading' && !email.configured) ? null
    : email === 'loading' ? 'loading' : emailWeek(email.campaigns, new Date(updatedAt ?? 0))
  if (!adsNews && !emailNews) return null

  return (
    <section aria-label="This week in marketing" className="rounded-card bg-accent-soft p-4 ring-1 ring-gold/30 sm:p-5">
      <h2 className="m-0 text-body font-semibold">This week in marketing</h2>
      <p className="mb-3 mt-0.5 text-caption text-muted">The last 7 days against the 7 before</p>
      <ul className="m-0 grid list-none gap-3 p-0">
        {adsNews && <Line icon="meta" label="Meta ads" news={adsNews} />}
        {emailNews && <Line icon="mailchimp" label="Email" news={emailNews} />}
      </ul>
    </section>
  )
}
