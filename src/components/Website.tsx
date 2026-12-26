import { useRef, useState } from 'react'
import { SOURCES, type Lead } from '../lib/leads'
import { NOT_RECORDED, websiteLeadsByChannel } from '../lib/cameFrom'
import { capturedLabel } from '../lib/dates'
import { channels, eventCount, localSessions, minutes, parseClarityCsv, percent, type ClaritySnapshot, type Counted } from '../lib/clarity'
import type { SavedSnapshot } from '../hooks/useSnapshots'
import { ErrorBanner } from './ErrorBanner'
import { PageHeader } from './PageHeader'

interface Props {
  snapshots: SavedSnapshot[]
  leads: Lead[]
  onSave: (data: ClaritySnapshot) => Promise<boolean>
  error: string | null
  onDismissError: () => void
}

const range = (s: ClaritySnapshot) => {
  const f = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `${f(s.rangeStart)} to ${f(s.rangeEnd)}`
}

/** Leads that arrived in the snapshot's dates, by source. */
const leadsIn = (leads: Lead[], s: ClaritySnapshot) => {
  const mine = leads.filter((l) => l.leadDate >= s.rangeStart && l.leadDate <= s.rangeEnd)
  return Object.fromEntries(SOURCES.map((src) => [src, mine.filter((l) => l.source === src).length])) as Record<string, number>
}

function Bars({ rows, total, limit = 8 }: { rows: Counted[]; total: number; limit?: number }) {
  const top = Math.max(1, ...rows.map((r) => r.sessions))
  return (
    <ul className="m-0 list-none p-0">
      {rows.slice(0, limit).map((r) => (
        <li key={r.label} className="border-t border-line py-2 text-small first:border-0">
          <div className="flex justify-between gap-3">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 tabular-nums text-muted">{r.sessions} · {percent(r.sessions, total)}</span>
          </div>
          <div className="mt-1 h-1 rounded-full bg-line"><div className="h-1 rounded-full bg-fg" style={{ width: `${(r.sessions / top) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  )
}

const Stat = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="bg-surface p-4">
    <div className="text-caption text-muted">{label}</div>
    <div className="mt-2 text-title font-semibold tabular-nums">{value}</div>
    {note && <div className="mt-1 text-caption text-muted">{note}</div>}
  </div>
)

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="min-w-0">
    <h2 className="mb-2 text-body font-semibold">{title}</h2>
    <div className="rounded-card border border-line bg-surface px-4 py-2">{children}</div>
  </section>
)

/**
 * Website leads in the snapshot's dates by where they came from, next to the visits Clarity saw from the same place.
 * Moving between our own pages and visits to a local copy are not ways in, so they are left out.
 */
function LeadChannels({ leads, s }: { leads: Lead[]; s: ClaritySnapshot }) {
  const byLeads = websiteLeadsByChannel(leads.filter((l) => l.leadDate >= s.rangeStart && l.leadDate <= s.rangeEnd))
  const visits = new Map<string, number>(channels(s).map((c) => [c.label, c.sessions]))
  const leadCount = new Map<string, number>(byLeads.map((r) => [r.label, r.leads]))
  const rows = [...new Set([...byLeads.map((r) => r.label as string), ...visits.keys()])]
    .filter((label) => label !== 'Our own site' && label !== 'Local testing')
    .map((label) => ({ label, leads: leadCount.get(label) ?? 0, visits: visits.get(label) ?? 0 }))
    .sort((a, b) => Number(a.label === NOT_RECORDED) - Number(b.label === NOT_RECORDED) || b.leads - a.leads || b.visits - a.visits)

  return (
    <section className="mt-8" aria-labelledby="lead-channels">
      <h2 id="lead-channels" className="mb-2 text-body font-semibold">Where website leads came from</h2>
      <div className="overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full text-left text-small">
          <thead className="text-caption text-muted">
            <tr><th className="px-4 py-2 font-normal">Came from</th><th className="px-4 py-2 font-normal">Visits</th><th className="px-4 py-2 font-normal">Website leads</th><th className="px-4 py-2 font-normal">Visits that became leads</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-line">
                <td className="px-4 py-2">{r.label}</td>
                <td className="px-4 py-2 tabular-nums">{r.visits || '—'}</td>
                <td className="px-4 py-2 tabular-nums">{r.leads}</td>
                <td className="px-4 py-2 tabular-nums">{r.visits ? percent(r.leads, r.visits) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mb-0 mt-2 max-w-prose text-caption text-muted">
        Visits come from Clarity's list of referrers, which covers only the busiest sites and leaves out visits with no link, so they are a minimum. A website lead shows {NOT_RECORDED} if it came in before the website started noting where visitors came from, or if the visitor turned off tracking.
      </p>
    </section>
  )
}

/** Website traffic from Clarity next to the leads it should have produced. Numbers come from importing Clarity's dashboard CSV. */
export function Website({ snapshots, leads, onSave, error, onDismissError }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pick, setPick] = useState<string | null>(null)
  const current = snapshots.find((s) => s.id === pick) ?? snapshots[0]
  const s = current?.data

  const choose = async (file: File | undefined) => {
    if (!file) return
    try {
      const data = parseClarityCsv(await file.text())
      if (await onSave(data)) {
        setPick(null)
        setMessage(`Imported ${range(data)}.`)
      } else setMessage(null)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not read that file.')
    }
    if (input.current) input.current.value = ''
  }

  const importer = (
    <>
      <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Clarity export file" onChange={(e) => void choose(e.target.files?.[0])} />
      <button className="btn" onClick={() => input.current?.click()}>Import Clarity CSV</button>
    </>
  )

  if (!s)
    return (
      <>
        <PageHeader title="Website" actions={importer} />
        {error && <ErrorBanner message={error} onDismiss={onDismissError} className="mb-4" />}
        <p className="m-0 max-w-prose text-body text-muted">
          No website numbers yet. In Microsoft Clarity, open the dashboard, export it as CSV, and import the file here. Each import is kept, so the page can show how traffic changes.
        </p>
        {message && <p role="status" className="mt-3 text-small">{message}</p>}
      </>
    )

  const local = localSessions(s)
  const inLeads = leadsIn(leads, s)
  const quote = eventCount(s, 'Request quote')
  const contact = eventCount(s, 'Contact us')
  const submit = eventCount(s, 'Submit form')
  const chans = channels(s)

  return (
    <>
      <PageHeader title="Website" actions={importer}>
        {snapshots.length > 1 ? (
          <select aria-label="Date range" className="rounded-control border border-line-strong bg-surface px-2 py-1 text-small" value={current.id} onChange={(e) => setPick(e.target.value)}>
            {snapshots.map((x) => <option key={x.id} value={x.id}>{range(x.data)}</option>)}
          </select>
        ) : (
          <span className="text-small text-muted">{range(s)}</span>
        )}
      </PageHeader>
      {error && <ErrorBanner message={error} onDismiss={onDismissError} className="mb-4" />}
      {message && <p role="status" className="mb-4 text-small">{message}</p>}

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-line bg-line md:grid-cols-5">
        <Stat label="Sessions" value={String(s.sessions)} note={`${s.botSessions} bot sessions left out`} />
        <Stat label="Unique users" value={String(s.uniqueUsers)} note={`${percent(s.returningSessions, s.sessions)} of sessions are returning`} />
        <Stat label="Pages per session" value={s.pagesPerSession.toFixed(2)} />
        <Stat label="Scroll depth" value={`${Math.round(s.scrollDepth)}%`} note="average" />
        <Stat label="Active time" value={minutes(s.activeSeconds)} note={`of ${minutes(s.totalSeconds)} on the page`} />
      </div>

      {(local > 0 || s.countries[0]) && (
        <p className="mb-0 mt-4 max-w-prose text-small text-muted">
          {local > 0 && <>At least {local} of these sessions ({percent(local, s.sessions)}) were on a local copy of the site, so they are testing, not visitors. </>}
          {s.countries[0] && <>The busiest country is {s.countries[0].label} with {s.countries[0].sessions} sessions; if that is the team, those are not visitors either. </>}
          Mark team devices with <code>?ts9_internal=1</code> to keep them out of later imports.
        </p>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <Section title="Where visits came from"><Bars rows={chans} total={s.sessions} /></Section>
        <Section title="What visitors did">
          <ul className="m-0 list-none p-0 text-small">
            {[['Started a quote request', quote], ['Opened contact', contact], ['Sent a form', submit]].map(([label, n]) => (
              <li key={label as string} className="flex justify-between border-t border-line py-2 first:border-0"><span>{label}</span><span className="tabular-nums text-muted">{n} sessions · {percent(n as number, s.sessions)}</span></li>
            ))}
            <li className="flex justify-between border-t border-line py-2"><span>Website leads in the tracker, same dates</span><span className="tabular-nums text-muted">{inLeads.Website}</span></li>
            <li className="flex justify-between border-t border-line py-2"><span>Meta lead ads in the tracker, same dates</span><span className="tabular-nums text-muted">{inLeads['Meta lead ad']}</span></li>
          </ul>
        </Section>
        <Section title="Top pages"><Bars rows={s.topPages} total={s.sessions} limit={10} /></Section>
        <Section title="Where it went wrong">
          <ul className="m-0 list-none p-0 text-small">
            {[
              ['Dead clicks (clicks that did nothing)', `${percent(s.deadClicks, s.sessions)}`],
              ['Quick backs (left straight away)', `${percent(s.quickBacks, s.sessions)}`],
              ['Rage clicks', percent(s.rageClicks, s.sessions)],
              ['Page speed score', `${Math.round(s.performance.score)} / 100`],
              ['Interaction delay', `${Math.round(s.performance.inpMs)} ms${s.performance.inpMs > 200 ? ' (Clarity says to improve)' : ''}`],
              ['JavaScript errors', String(s.jsErrors.reduce((n, e) => n + e.sessions, 0))],
            ].map(([k, v]) => (
              <li key={k} className="flex justify-between gap-3 border-t border-line py-2 first:border-0"><span>{k}</span><span className="tabular-nums text-muted">{v}</span></li>
            ))}
          </ul>
        </Section>
      </div>

      <LeadChannels leads={leads} s={s} />

      {snapshots.length > 1 && (
        <section className="mt-8" aria-labelledby="site-history">
          <h2 id="site-history" className="mb-2 text-body font-semibold">Earlier imports</h2>
          <div className="overflow-x-auto rounded-card border border-line bg-surface">
            <table className="w-full min-w-[32rem] text-left text-small">
              <thead className="text-caption text-muted"><tr><th className="px-4 py-2 font-normal">Dates</th><th className="px-4 py-2 font-normal">Sessions</th><th className="px-4 py-2 font-normal">Quote starts</th><th className="px-4 py-2 font-normal">Website leads</th><th className="px-4 py-2 font-normal">Imported</th></tr></thead>
              <tbody>
                {snapshots.map((x) => (
                  <tr key={x.id} className="border-t border-line">
                    <td className="px-4 py-2">{range(x.data)}</td>
                    <td className="px-4 py-2 tabular-nums">{x.data.sessions}</td>
                    <td className="px-4 py-2 tabular-nums">{eventCount(x.data, 'Request quote')}</td>
                    <td className="px-4 py-2 tabular-nums">{leadsIn(leads, x.data).Website}</td>
                    <td className="px-4 py-2 text-muted">{capturedLabel(x.importedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  )
}
