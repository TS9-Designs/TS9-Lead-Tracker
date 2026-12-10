import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { MailchimpSummary } from '../lib/mailchimp'
import { Badge } from './Icon'

// Mailchimp's yellow along the top marks these cards as theirs.
const card = 'min-w-0 rounded-card border border-line border-t-4 border-t-[#ffe01b] bg-surface p-4'
const heading = 'm-0 flex items-center gap-2 text-[15px] font-semibold'
const badge = <Badge name="mail" brand="mailchimp" size="md" />
const percent = (n: number | null) => (n === null ? '—' : `${(n * 100).toFixed(1)}%`)
const count = (n: number) => n.toLocaleString('en-US')
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function useMailchimp() {
  const [data, setData] = useState<MailchimpSummary | 'loading' | 'failed'>('loading')
  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const { data: s } = await supabase.auth.getSession()
        const res = await fetch('/api/mailchimp-summary', { headers: { Authorization: `Bearer ${s.session?.access_token ?? ''}` } })
        if (!res.ok) throw new Error(String(res.status))
        const body = (await res.json()) as MailchimpSummary
        if (active) setData(body)
      } catch {
        if (active) setData('failed')
      }
    })()
    return () => {
      active = false
    }
  }, [])
  return data
}

/** Audience size and how the last few emails did, read live from Mailchimp. */
export function MailchimpPanel() {
  const data = useMailchimp()
  const note = (text: string) => (
    <section className={card}>
      <h2 className={heading}>{badge}Mailchimp</h2>
      <p className="mt-2 text-[13px] text-muted">{text}</p>
    </section>
  )
  if (data === 'loading') return note('Loading from Mailchimp…')
  if (data === 'failed') return note('Could not reach Mailchimp just now. Reload to try again.')
  if (!data.configured) return note('Not connected yet. Add the Mailchimp API key in Netlify to see contacts and email results here.')

  const share = data.contacts ? Math.round((data.emailSubscribers / data.contacts) * 100) : 0
  return (
    <section className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-stretch gap-3.5">
      <div className={card}>
        <h2 className={heading}>{badge}Mailchimp audience</h2>
        <div className="mt-3 text-[30px] font-semibold leading-none tabular-nums">{count(data.emailSubscribers)}</div>
        <div className="mt-2 text-xs text-muted">email subscribers of {count(data.contacts)} contacts</div>
        <div className="mt-3 h-2 rounded-full bg-[var(--step-empty)]">
          <div className="h-2 rounded-full bg-[#ffe01b]" style={{ width: `${share}%` }} />
        </div>
      </div>
      <div className={card}>
        <h2 className={heading}>{badge}Recent emails</h2>
        {data.campaigns.length === 0 ? (
          <p className="mt-2 text-[13px] text-muted">No emails sent yet.</p>
        ) : (
          <ul className="mt-2">
            {data.campaigns.map((c) => (
              <li key={c.sentAt + c.subject} className="border-t border-line py-2.5 first:border-t-0">
                <div className="truncate text-[13px] font-semibold" title={c.subject}>{c.subject}</div>
                <div className="mt-0.5 text-xs tabular-nums text-muted">
                  {day(c.sentAt)} · {count(c.recipients)} sent · {percent(c.openRate)} opened · {percent(c.clickRate)} clicked
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
