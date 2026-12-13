import type { ReactNode } from 'react'
import { greeting } from '../lib/greeting'
import { summarize, todayStr, todayYM, type Lead, type ProgressEntry } from '../lib/leads'
import { attentionFor } from '../lib/requests'
import { useNameOf, useRoleOf } from '../lib/team'
import { useRequests } from '../lib/requestsContext'
import { navigate } from '../lib/router'
import { Bone } from './Bone'

interface Props {
  email: string
  leads: Lead[]
  updates: ProgressEntry[]
  loaded: boolean
  onOpen: (lead: Lead) => void
}

const longDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

function Fact({ label, value, note, onClick }: { label: string; value: ReactNode; note: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group min-w-0 cursor-pointer border-b border-line py-4 text-left last:border-b-0 md:border-b-0 md:border-l md:px-8 md:py-0 md:first:border-l-0 md:first:pl-0">
      <span className="block text-caption text-muted">{label}</span>
      <span className="mt-2 block truncate text-heading font-semibold group-hover:underline md:text-title">{value}</span>
      <span className="mt-1 block truncate text-small text-muted">{note}</span>
    </button>
  )
}

/** The top of the dashboard: a greeting over one of our projects, then who to start with. */
export function Welcome({ email, leads, updates, loaded, onOpen }: Props) {
  const { requests } = useRequests()
  const name = useNameOf()(email)
  const roleOf = useRoleOf()
  const today = todayStr()

  // The same list as "Needs you today" on the Leads page.
  const items = attentionFor(email, roleOf(email), leads, updates, requests)
  const waiting = new Set(items.map((i) => i.leadId)).size
  const first = items.length ? leads.find((l) => l.id === items[0].leadId) : undefined
  const quietOnly = items.every((i) => i.kind === 'follow-up')
  const message =
    !loaded ? 'Loading your leads…'
    : waiting === 0 ? 'Nobody is waiting on you today.'
    : quietOnly ? `${waiting} ${waiting === 1 ? 'person is' : 'people are'} waiting to hear from you today.`
    : `${waiting} ${waiting === 1 ? 'lead needs' : 'leads need'} you today.`

  const call = leads
    .filter((l) => l.stage === 'Call booked' && l.callDate && l.callDate >= today)
    .sort((a, b) => a.callDate!.localeCompare(b.callDate!))[0]
  const month = summarize(leads, todayYM())

  return (
    <section aria-label="Welcome">
      <div className="relative h-[300px] overflow-hidden rounded-card bg-[#0f172a] md:h-[340px]">
        <img src="/login.webp" alt="" className="absolute inset-0 size-full object-cover object-[45%_50%]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,12,24,0.25)_0%,rgba(8,12,24,0.12)_30%,rgba(8,12,24,0.3)_55%,rgba(8,12,24,0.85)_100%)]" />

        <div className="absolute inset-x-5 bottom-6 text-white md:inset-x-10 md:bottom-9">
          <h1 className="m-0 text-hero font-semibold tracking-tight">
            {greeting()}, {name}.
          </h1>
          <p className="m-0 mt-2 text-lead font-light md:mt-3 md:text-heading">{message}</p>
        </div>
      </div>

      {!loaded ? (
        // The same three spaces, waiting for their numbers.
        <div aria-busy="true" aria-label="Loading" className="mx-2 grid md:mx-0 md:grid-cols-3 md:border-b md:border-line md:py-8">
          {['Start with', 'Next call', 'This month'].map((label) => (
            <div key={label} className="min-w-0 border-b border-line py-4 last:border-b-0 md:border-b-0 md:border-l md:px-8 md:py-0 md:first:border-l-0 md:first:pl-0">
              <span className="block text-caption text-muted">{label}</span>
              <span className="mt-2 block text-heading md:text-title"><Bone className="h-[0.9em] w-40" /></span>
              <span className="mt-1 block text-small"><Bone className="h-[0.9em] w-52" /></span>
            </div>
          ))}
        </div>
      ) : (
        <div className="mx-2 grid md:mx-0 md:grid-cols-3 md:border-b md:border-line md:py-8">
          <Fact
            label="Start with"
            value={first ? first.name || '(no name)' : 'All caught up'}
            note={first ? items[0].text : 'See every lead'}
            onClick={() => (first ? onOpen(first) : navigate('/leads'))}
          />
          <Fact
            label="Next call"
            value={call ? (call.callDate === today ? 'Today' : longDate(call.callDate!)) : 'None booked'}
            note={call ? [call.name, call.type].filter(Boolean).join(', ') : 'See every lead'}
            onClick={() => (call ? onOpen(call) : navigate('/leads'))}
          />
          <Fact
            label="This month"
            value={`${month.leads.length} new ${month.leads.length === 1 ? 'lead' : 'leads'}`}
            note={`${month.calls} ${month.calls === 1 ? 'call' : 'calls'} booked, ${month.clients} paid`}
            onClick={() => navigate('/leads')}
          />
        </div>
      )}
    </section>
  )
}
