import { useMemo, useState, type ReactNode } from 'react'
import {
  STAGES,
  STAGE_COLOR,
  followUpOf,
  sizeLabel,
  stagePatch,
  todayStr,
  type Lead,
  type ProgressEntry,
  type Stage,
} from '../lib/leads'
import { attentionFor, openRequests, type AttentionItem } from '../lib/requests'
import { useRequests } from '../lib/requestsContext'
import { searchLeads } from '../lib/search'
import { dialable, useRoleOf } from '../lib/team'
import { capturedLabel, shortDate } from '../lib/dates'
import { faPhone } from '@fortawesome/free-solid-svg-icons'
import { LeadAvatar } from './LeadAvatar'
import { Svg } from './Svg'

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

// A phone shows each lead as a small card (initials, name and project, stage and activity, a call button);
// a wider screen lines them up in columns.
const cols = 'md:grid-cols-[2rem_minmax(0,1.2fr)_minmax(0,1.5fr)_160px_150px_120px] md:gap-x-4'

/** Every lead on one line, with the people waiting on you at the top. */
export function LeadList({ leads, monthLeads, updates, query, me, onUpdate, onOpen }: Props) {
  const [tab, setTab] = useState<Tab>('All')
  const roleOf = useRoleOf()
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
  for (const item of attentionFor(me ?? '', roleOf(me), leads, updates, requests))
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
      <li
        key={l.id}
        className={`relative -mx-2 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-control px-2 py-3 text-small before:absolute before:inset-x-2 before:bottom-0 before:h-px before:bg-line hover:bg-soft ${cols}`}
      >
        <LeadAvatar name={l.name} stage={l.stage} className="row-span-3 size-9 self-start text-caption md:row-span-1 md:size-8 md:self-center" />
        <div className="col-start-2 flex min-w-0 items-center gap-2 md:row-start-1">
          {/* Stretched over the whole row, so anywhere on it opens the lead. */}
          <button className="min-w-0 cursor-pointer truncate text-left font-semibold after:absolute after:inset-0 after:rounded-control" onClick={() => onOpen(l.id)}>
            {l.name || '(no name)'}
          </button>
          {asked.has(l.id) && <span className="shrink-0 rounded-button bg-accent-soft px-2 text-caption font-medium text-fg ring-1 ring-gold/40" title="A request is waiting on this lead">asked</span>}
        </div>
        <div className="col-start-2 min-w-0 md:col-start-3 md:row-start-1">
          <div className="truncate">{l.type || '—'}</div>
          {detail && <div className="truncate text-caption text-muted" title={detail}>{detail}</div>}
        </div>
        <div className="col-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 md:contents">
          <label
            className="relative z-10 inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-button py-0.5 pl-2 pr-1 max-md:py-1.5 has-focus-visible:ring-2 has-focus-visible:ring-fg md:col-start-4 md:row-start-1"
            style={{ background: `color-mix(in srgb, ${STAGE_COLOR[l.stage]} 30%, var(--surface))` }}
          >
            <span className="size-2 shrink-0 rounded-full" style={{ background: STAGE_COLOR[l.stage] }} aria-hidden="true" />
            <span className="pr-1 text-caption font-medium text-fg" aria-hidden="true">{l.stage}</span>
            {/* The picker lies over the label, invisible, at a size Safari on a phone does not zoom into. On a phone it
                reaches down to the end of the row, so it is a fingertip tall. */}
            <select
              className="absolute inset-0 w-full cursor-pointer appearance-none text-base opacity-0 max-md:-bottom-3 max-md:-top-1"
              aria-label={`Stage for ${l.name}`}
              value={l.stage}
              onChange={(e) => onUpdate(l.id, stagePatch(l, e.target.value as Stage))}
            >
              {STAGES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <div className={`flex items-center gap-1.5 text-caption md:col-start-5 md:row-start-1 md:text-small ${a.late ? 'font-medium text-danger' : 'text-muted'}`}>
            {a.late && <span className="size-1.5 shrink-0 rounded-full bg-danger" aria-hidden="true" />}
            {a.text}
          </div>
        </div>
        <div className="col-start-3 row-span-3 row-start-1 tabular-nums md:col-start-6 md:row-span-1">
          {l.phone && (
            <>
              {/* Tapping it dials on a phone; on a computer the number is there to read or copy. */}
              <a
                className="btn btn-primary relative z-10 size-11 px-0 md:hidden"
                href={`tel:${dialable(l.phone)}`}
                aria-label={`Call ${l.name || l.phone}`}
              >
                <Svg icon={faPhone} className="w-[1em]" />
              </a>
              <span className="relative z-10 hidden md:inline">{l.phone}</span>
            </>
          )}
        </div>
      </li>
    )
  }

  const section = (title: string, note: ReactNode, items: Lead[], empty: string, dot?: string) => (
    <section className="mt-7" aria-label={title}>
      <div className="flex items-baseline justify-between gap-3 border-b border-line-strong pb-2 text-small">
        <h2 className="m-0 flex items-center gap-2 font-semibold">
          {dot && <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />}
          {title}
          <span className="rounded-button bg-soft px-2 text-caption font-medium text-muted">{items.length}</span>
        </h2>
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
      <div className="scrollbar-none mt-5 flex gap-6 overflow-x-auto border-b border-line text-small max-md:pr-10 max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-2.5rem),transparent)]" role="group" aria-label="Stage">
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={t === tab}
            onClick={() => { setTab(t); setAllUrgent(false) }}
            className="group flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 border-transparent pb-2.5 text-muted max-md:min-w-11 max-md:pt-3.5 hover:text-fg aria-pressed:border-fg aria-pressed:font-semibold aria-pressed:text-fg"
          >
            {t !== 'All' && <span className="size-2 rounded-full" style={{ background: STAGE_COLOR[t] }} aria-hidden="true" />}
            {t === 'New lead' ? 'New' : t === 'Paid / started' ? 'Paid' : t}
            <span className="rounded-button bg-soft px-1.5 text-caption font-medium text-muted group-aria-pressed:bg-fg group-aria-pressed:text-bg">{count(t)}</span>
          </button>
        ))}
      </div>
      <div className={`mt-4 hidden text-caption text-muted md:grid ${cols}`} aria-hidden="true">
        <span />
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
          'bg-gold',
        )}
      {section(urgent.length > 0 ? 'Everyone else' : 'Leads', 'Newest first', rest, 'No leads here this month.')}
    </>
  )
}
