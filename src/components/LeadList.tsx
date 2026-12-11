import { useMemo, useState, type ReactNode } from 'react'
import {
  STAGES,
  followUpOf,
  sizeLabel,
  stagePatch,
  todayStr,
  type Lead,
  type ProgressEntry,
  type Stage,
} from '../lib/leads'
import { MARTIN, PEOPLE, attentionFor, openRequests, type AttentionItem } from '../lib/requests'
import { useRequests } from '../lib/requestsContext'
import { searchLeads } from '../lib/search'
import { dialable } from '../lib/team'
import { capturedLabel, shortDate } from '../lib/dates'

interface Props {
  leads: Lead[] // every lead, any month
  monthLeads: Lead[]
  updates: ProgressEntry[]
  query: string
  me: string | null
  onUpdate: (id: string, patch: Partial<Lead>) => void
  onOpen: (id: string) => void
}

type Tab = 'All' | Stage

/** How many people "Needs you today" shows before you ask for the rest. */
const TOP = 5

const DOT: Record<Stage, string> = {
  'New lead': 'var(--step-1)',
  Contacted: 'var(--step-2)',
  'Call booked': 'var(--step-3)',
  'Proposal sent': 'var(--step-4)',
  'Paid / started': 'var(--step-5)',
  'City approval': 'var(--step-6)',
  Lost: 'var(--line-strong)',
}

const newest = (a: Lead, b: Lead) => (b.capturedAt ?? `${b.leadDate}T00:00`).localeCompare(a.capturedAt ?? `${a.leadDate}T00:00`)

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** A few words on where things stand; red when it is waiting on someone. */
function activity(l: Lead, entries: ProgressEntry[], waiting?: AttentionItem['kind']) {
  if (waiting === 'request') return { text: 'Asked you a question', late: true }
  if (waiting === 'payment') return { text: 'Add the payment amount', late: true }
  const flag = followUpOf(l, entries)
  if (flag) {
    const text =
      l.stage === 'Call booked' ? (flag.days === 0 ? 'Call is today' : `Call was ${days(flag.days)} ago`)
      : l.stage === 'New lead' ? `Not contacted, ${days(flag.days)}`
      : `Quiet for ${days(flag.days)}`
    return { text, late: true }
  }
  if (l.stage === 'Call booked' && l.callDate && l.callDate >= todayStr()) return { text: `Call ${shortDate(l.callDate)}`, late: false }
  return { text: l.capturedAt ? capturedLabel(l.capturedAt) : shortDate(l.leadDate), late: false }
}

const grid = 'md:grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_150px_150px_130px] md:items-center md:gap-4'

/** Every lead on one line, with the people waiting on you at the top. */
export function LeadList({ leads, monthLeads, updates, query, me, onUpdate, onOpen }: Props) {
  const [tab, setTab] = useState<Tab>('All')
  const [allUrgent, setAllUrgent] = useState(false)
  const { requests } = useRequests()
  const asked = useMemo(() => new Set(openRequests(requests).map((r) => r.leadId)), [requests])
  const entries = useMemo(() => {
    const map = new Map<string, ProgressEntry[]>()
    for (const u of updates) map.set(u.leadId, [...(map.get(u.leadId) ?? []), u])
    return map
  }, [updates])

  const inTab = (l: Lead) => (tab === 'All' ? l.stage !== 'Lost' : l.stage === tab)
  const searching = query.trim() !== ''
  const found = searching ? searchLeads(leads, query).sort(newest) : []
  // What is waiting on the person signed in, whichever month the lead came in. Requests come first.
  const waiting = new Map<string, AttentionItem['kind']>()
  for (const item of attentionFor(me && PEOPLE.includes(me) ? me : MARTIN, leads, updates, requests))
    if (!waiting.has(item.leadId)) waiting.set(item.leadId, item.kind)
  const byId = new Map(leads.map((l) => [l.id, l]))
  const urgent = [...waiting.keys()].map((id) => byId.get(id)!).filter(inTab)
  const top = allUrgent ? urgent : urgent.slice(0, TOP)
  const shownAbove = new Set(top.map((l) => l.id))
  const rest = monthLeads.filter((l) => inTab(l) && !shownAbove.has(l.id)).sort(newest)

  const row = (l: Lead) => {
    const a = activity(l, entries.get(l.id) ?? [], shownAbove.has(l.id) ? waiting.get(l.id) : undefined)
    const detail = [sizeLabel(l.sizeText), l.location].filter(Boolean).join(' · ')
    return (
      <li key={l.id} className={`border-b border-line py-2.5 text-small ${grid}`}>
        <div className="flex min-w-0 items-center gap-2">
          <button className="min-w-0 cursor-pointer truncate text-left font-semibold hover:underline" onClick={() => onOpen(l.id)}>
            {l.name || '(no name)'}
          </button>
          {asked.has(l.id) && <span className="shrink-0 rounded-control bg-accent-soft px-1.5 text-caption text-accent" title="A request is waiting on this lead">asked</span>}
        </div>
        <div className="min-w-0">
          <div className="truncate">{l.type || '—'}</div>
          {detail && <div className="truncate text-caption text-muted" title={detail}>{detail}</div>}
        </div>
        <div className="mt-1 flex items-center gap-2 md:mt-0">
          <span className="size-2.5 shrink-0 rounded-full" style={{ background: DOT[l.stage] }} aria-hidden="true" />
          <select
            className="cell appearance-none"
            aria-label={`Stage for ${l.name}`}
            value={l.stage}
            onChange={(e) => onUpdate(l.id, stagePatch(l, e.target.value as Stage))}
          >
            {STAGES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className={`mt-1 md:mt-0 ${a.late ? 'text-danger' : 'text-muted'}`}>{a.text}</div>
        <div className="mt-1 tabular-nums md:mt-0">
          {/* Tapping the number dials it on a phone; on a computer it is just there to read or copy. */}
          {l.phone && (
            <>
              <a className="text-fg underline underline-offset-2 md:hidden" href={`tel:${dialable(l.phone)}`}>{l.phone}</a>
              <span className="hidden md:inline">{l.phone}</span>
            </>
          )}
        </div>
      </li>
    )
  }

  const section = (title: string, note: ReactNode, items: Lead[], empty: string) => (
    <section className="mt-7" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3 border-b border-fg pb-2 text-small">
        <h2 className="m-0 font-semibold">{title}</h2>
        <span className="text-caption text-muted">{note}</span>
      </div>
      {items.length === 0 ? <p className="py-4 text-small text-muted">{empty}</p> : <ul>{items.map(row)}</ul>}
    </section>
  )

  if (searching)
    return section('Search results', `${found.length} in all months`, found, 'Nobody matches that.')

  const tabs: Tab[] = ['All', ...STAGES]
  const count = (t: Tab) => monthLeads.filter((l) => (t === 'All' ? l.stage !== 'Lost' : l.stage === t)).length

  return (
    <>
      <div className="mt-5 flex gap-6 overflow-x-auto border-b border-line text-small" role="group" aria-label="Stage">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            onClick={() => { setTab(t); setAllUrgent(false) }}
            className="shrink-0 cursor-pointer border-b-2 border-transparent pb-2.5 text-muted hover:text-fg aria-pressed:border-fg aria-pressed:font-semibold aria-pressed:text-fg"
          >
            {t === 'New lead' ? 'New' : t === 'Paid / started' ? 'Paid' : t} <span className="font-normal text-muted">{count(t)}</span>
          </button>
        ))}
      </div>
      <div className={`mt-4 hidden text-caption text-muted ${grid}`} aria-hidden="true">
        <span>Name</span><span>Project</span><span>Stage</span><span>Last activity</span><span>Phone</span>
      </div>
      {urgent.length > 0 &&
        section(
          'Needs you today',
          urgent.length > TOP ? (
            <button className="cursor-pointer hover:text-fg" onClick={() => setAllUrgent((v) => !v)}>
              {allUrgent ? `Show top ${TOP}` : `Show all ${urgent.length}`}
            </button>
          ) : `${urgent.length} waiting`,
          top,
          '',
        )}
      {section(urgent.length > 0 ? 'Everyone else' : 'Leads', 'Newest first', rest, 'No leads here this month.')}
    </>
  )
}
