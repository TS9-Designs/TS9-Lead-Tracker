import { useSummary } from '../hooks/useSummary'
import type { MailchimpSummary } from '../lib/mailchimp'
import { Icon } from './Icon'
import { Change } from './Change'
import { UpdatedAgo } from './UpdatedAgo'

const card = 'min-w-0 rounded-card border border-line bg-surface p-4 sm:p-6'
const heading = 'm-0 flex items-center gap-2 text-sm font-semibold'
const badge = <Icon name="mailchimp" />
const percent = (n: number | null) => (n === null ? '—' : `${(n * 100).toFixed(1)}%`)
const count = (n: number) => n.toLocaleString('en-US')
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** A rate with an arrow showing how it moved from the email sent before it, in percentage points. */
function Rate({ now, before }: { now: number | null; before: number | null | undefined }) {
  const by = now === null || before === null || before === undefined ? null : Math.round((now - before) * 1000) / 10
  return (
    <>
      <div>{percent(now)}</div>
      {by !== null && <Change by={by} text={Math.abs(by).toFixed(1)} good="up" />}
    </>
  )
}

/** Audience size and how the last few emails did, read live from Mailchimp. */
export function MailchimpPanel() {
  const { data, updatedAt } = useSummary<MailchimpSummary>('/api/mailchimp-summary')
  const note = (text: string) => (
    <section className={card}>
      <h2 className={heading}>{badge}Mailchimp</h2>
      <p className="mt-2 text-[13px] text-muted">{text}</p>
    </section>
  )
  if (data === 'loading') return note('Loading from Mailchimp…')
  if (data === 'failed') return note('Could not reach Mailchimp just now. Reload to try again.')
  if (!data.configured) return note('Not connected yet. Add the Mailchimp API key in Netlify to see contacts and email results here.')

  const num = 'py-2 pl-4 text-right tabular-nums'
  return (
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={heading}>{badge}Mailchimp</h2>
        <UpdatedAgo at={updatedAt} />
      </div>
      <p className="mb-0 mt-1 text-xs tabular-nums text-muted">
        {count(data.emailSubscribers)} email subscribers of {count(data.contacts)} contacts. Arrows compare each email with the one before.
      </p>
      {data.campaigns.length === 0 ? (
        <p className="mb-0 mt-4 text-[13px] text-muted">No emails sent yet.</p>
      ) : (
        <table className="mt-4 w-full table-fixed border-collapse text-[13px]">
          <thead className="text-xs text-muted">
            <tr>
              <th className="pb-2 text-left font-normal">Recent emails</th>
              <th className="hidden w-24 pb-2 pl-4 text-right font-normal sm:table-cell">Sent</th>
              <th className="w-20 pb-2 pl-4 text-right font-normal">Opened</th>
              <th className="w-20 pb-2 pl-4 text-right font-normal">Clicked</th>
            </tr>
          </thead>
          <tbody>
            {data.campaigns.slice(0, 4).map((c, i) => (
              <tr key={c.sentAt + c.subject} className="border-t border-line">
                <td className="py-2">
                  <div className="truncate" title={c.subject}>{c.subject}</div>
                  <div className="text-xs text-muted">{day(c.sentAt)}</div>
                </td>
                <td className={`${num} hidden sm:table-cell`}>{count(c.recipients)}</td>
                <td className={num}><Rate now={c.openRate} before={data.campaigns[i + 1]?.openRate} /></td>
                <td className={num}><Rate now={c.clickRate} before={data.campaigns[i + 1]?.clickRate} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
