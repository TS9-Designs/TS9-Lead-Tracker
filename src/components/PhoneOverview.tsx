import type { ReactNode } from 'react'
import type { Section } from '../hooks/usePrefs'
import { useSummary } from '../hooks/useSummary'
import { money, owedOf, stillOwed, summarize, todayStr, todayYM, type Lead, type ProgressEntry } from '../lib/leads'
import { sendTime, type MailchimpSummary } from '../lib/mailchimp'
import type { MetaAdsSummary } from '../lib/metaAds'
import { Change } from './Change'
import { Icon } from './Icon'
import { BonusCard } from './BonusCard'
import { WeeklyMarketing } from './WeeklyMarketing'
import { shortDate } from '../lib/dates'
import { MARKETING } from './marketing'
import { UpdatedAgo } from './UpdatedAgo'
import { FROM_TEXTS, WEEKS, sendWeeks, textsSummary } from '../lib/texts'

interface Props {
  hidden: Section[]
  leads: Lead[]
  updates: ProgressEntry[]
  onOpen: (lead: Lead) => void
  onAdd: () => void
  onSeeLeads: () => void
}

const DAYS = 14
const arrived = (l: Lead) => l.capturedAt ?? `${l.leadDate}T00:00`

/** The dates of the last two weeks as YYYY-MM-DD, oldest first. */
function lastDays(today: string) {
  return Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(`${today}T12:00`)
    d.setDate(d.getDate() - (DAYS - 1 - i))
    return d.toLocaleDateString('en-CA')
  })
}

function Trend({ leads, today }: { leads: Lead[]; today: string }) {
  const days = lastDays(today)
  const counts = days.map((d) => leads.filter((l) => l.leadDate === d).length)
  const top = Math.max(1, ...counts)
  const points = counts.map((n, i) => [(i * 322) / (DAYS - 1) + 4, 72 - (n / top) * 64])
  const [x, y] = points[points.length - 1]
  return (
    <figure className="m-0">
      <svg viewBox="0 0 330 80" className="block w-full" role="img" aria-label={`New leads per day over the last two weeks: ${counts.join(', ')}`}>
        <polyline points={points.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--fg)" strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx={x} cy={y} r="4" fill="var(--gold)" />
        <line x1="0" y1="79" x2="330" y2="79" stroke="var(--line)" />
      </svg>
      <figcaption className="mt-2 flex justify-between text-caption text-muted">
        <span>{shortDate(days[0])}</span>
        <span>New leads per day</span>
        <span>Today</span>
      </figcaption>
    </figure>
  )
}

function Figure({ label, value, note }: { label: string; value: string; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-caption text-muted">{label}</div>
      <div className="mt-1.5 text-display font-light leading-none tabular-nums">{value}</div>
      {note && <div className="mt-2 text-caption text-muted">{note}</div>}
    </div>
  )
}

function Row({ title, detail, onClick }: { title: string; detail: string; onClick: () => void }) {
  return (
    <li className="border-b border-line">
      <button onClick={onClick} className="flex w-full cursor-pointer items-baseline justify-between gap-4 py-4 text-left text-body">
        <span className="truncate">{title || '(no name)'}</span>
        <span className="shrink-0 text-caption text-muted">{detail}</span>
      </button>
    </li>
  )
}

/** Under the greeting on a phone: one plain sentence, a trend line, four figures, then calls and new leads. */
export function PhoneOverview({ hidden, leads, onOpen, onAdd, onSeeLeads }: Props) {
  const today = todayStr()
  const month = summarize(leads, todayYM())
  const ads = useSummary<MetaAdsSummary>('/api/meta-ads-summary')
  const email = useSummary<MailchimpSummary>('/api/mailchimp-summary')
  const showAds = !hidden.includes('ads')
  const showEmail = !hidden.includes('email')
  // Only once any lead has come from a text, so a team that doesn't text sees no empty figure.
  const texts = !hidden.includes('texts') && leads.some((l) => l.source === FROM_TEXTS) ? textsSummary(leads, today) : null

  // Until the numbers arrive, or if they can't be fetched, the figure shows a dash.
  const meta = typeof ads.data === 'object' && ads.data.configured ? ads.data.month : null
  const campaigns = typeof email.data === 'object' && email.data.configured ? email.data.campaigns : []
  const [latestEmail, emailBefore] = campaigns
  // Only when Mailchimp shares the texts sent.
  const sends = !hidden.includes('texts') && typeof email.data === 'object' && email.data.configured ? email.data.texts : null
  const summary = typeof email.data === 'object' && email.data.configured ? email.data : null
  const nextEmail = summary?.scheduledEmails?.[0]
  const textsLater = summary?.scheduledTexts?.length ?? 0
  const sendWeek = sends ? sendWeeks(sends, new Date(email.updatedAt ?? 0))[WEEKS - 1] : null
  const opened = latestEmail?.openRate ?? null
  const openedBy = opened !== null && emailBefore?.openRate != null ? Math.round((opened - emailBefore.openRate) * 1000) / 10 : null

  const calls = hidden.includes('calls')
    ? []
    : leads
        .filter((l) => l.callDate && l.callDate >= today && l.stage !== 'Lost')
        .sort((a, b) => a.callDate!.localeCompare(b.callDate!))
        .slice(0, 3)
  const latest = hidden.includes('latest') ? [] : [...leads].sort((a, b) => arrived(b).localeCompare(arrived(a))).slice(0, 4)
  const owing = stillOwed(leads)
  const owedTotal = owing.reduce((a, l) => a + owedOf(l), 0)
  const strong = 'font-semibold'
  const list = 'm-0 list-none border-t border-line p-0'

  return (
    <div className="grid gap-8 px-2">
      <p className="m-0 text-title font-light leading-[1.4] tracking-tight">
        <span className={strong}>{month.leads.length} new {month.leads.length === 1 ? 'lead' : 'leads'}</span> this month.
        {showAds && meta && meta.leads > 0 && (
          <> Ad leads cost <span className={strong}>{money(meta.spend / meta.leads)}</span> each.</>
        )}
      </p>

      <WeeklyMarketing ads={showAds} email={showEmail} />

      <Trend leads={leads} today={today} />

      <section className="grid grid-cols-2 gap-x-4 gap-y-7 border-t border-line pt-7">
        {showAds && <Figure label="Ad spend this month" value={meta ? money(meta.spend) : '—'} />}
        {showAds && <Figure label="People reached" value={meta ? meta.reach.toLocaleString('en-US') : '—'} />}
        {showEmail && (
          <Figure
            label="Last email opened by"
            value={opened === null ? '—' : `${Math.round(opened * 100)}%`}
            note={
              (openedBy !== null || nextEmail) && (
                <>
                  {openedBy !== null && <Change by={openedBy} text={Math.abs(openedBy).toFixed(1)} good="up" />}
                  {nextEmail && <div className={openedBy !== null ? 'mt-1' : ''}>Next email {sendTime(nextEmail.sendAt)}</div>}
                </>
              )
            }
          />
        )}
        {sendWeek && (
          <Figure
            label="Texts sent this week"
            value={sendWeek.texts.toLocaleString('en-US')}
            note={`in ${sendWeek.sends} ${sendWeek.sends === 1 ? 'send' : 'sends'}${textsLater ? ` · ${textsLater} scheduled` : ''}`}
          />
        )}
        {texts && (
          <Figure
            label="Leads from texts this month"
            value={String(texts.thisMonth)}
            note={texts.share === null ? undefined : `${Math.round(texts.share * 100)}% of this month’s leads`}
          />
        )}
        <Figure label="Fees this month" value={money(month.fees)} note={`Bonus ${money(month.bonus)}`} />
        {(showAds || showEmail) && (
          <div className="col-span-2 -mt-2">
            <UpdatedAgo at={ads.updatedAt ?? email.updatedAt} />
          </div>
        )}
      </section>

      {owing.length > 0 && (
        <section>
          <h2 className="m-0 mb-3 flex justify-between text-small font-semibold">Still owed <span className="tabular-nums">{money(owedTotal)}</span></h2>
          <ul className={list} aria-label="Clients who still owe">
            {owing.slice(0, 3).map((l) => (
              <Row key={l.id} title={l.name} detail={`${money(owedOf(l))} of ${money(l.quote ?? 0)}`} onClick={() => onOpen(l)} />
            ))}
          </ul>
        </section>
      )}

      <BonusCard leads={leads} plain />

      {calls.length > 0 && (
        <section>
          <h2 className="m-0 mb-3 text-small font-semibold">Calls coming up</h2>
          <ul className={list}>
            {calls.map((l) => (
              <Row key={l.id} title={l.name} detail={l.callDate === today ? 'Today' : shortDate(l.callDate!)} onClick={() => onOpen(l)} />
            ))}
          </ul>
        </section>
      )}

      {latest.length > 0 && (
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="m-0 text-small font-semibold">Latest leads</h2>
            <button className="tap cursor-pointer text-caption text-muted" onClick={onSeeLeads}>View all</button>
          </div>
          <ul className={list}>
            {latest.map((l) => (
              <Row key={l.id} title={l.name} detail={shortDate(l.leadDate)} onClick={() => onOpen(l)} />
            ))}
          </ul>
        </section>
      )}

      <button className="btn btn-primary btn-lg w-full" onClick={onAdd}>Add lead</button>

      <nav aria-label="Marketing" className="flex justify-center gap-6">
        {MARKETING.map((m) => (
          <a key={m.label} href={m.href} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-1.5 text-caption text-muted no-underline">
            <Icon name={m.icon} />
            {m.label}
          </a>
        ))}
      </nav>
    </div>
  )
}
