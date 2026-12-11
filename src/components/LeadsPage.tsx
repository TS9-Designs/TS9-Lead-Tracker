import { useState, type ComponentProps } from 'react'
import { monthLabel, shiftMonth, summarize, type Lead, type ProgressEntry } from '../lib/leads'
import { AddLead } from './AddLead'
import { HowItWorks } from './HowItWorks'
import { LeadList } from './LeadList'
import { OpenRequests } from './OpenRequests'
import { Bone } from './Bone'


interface Props {
  /** False while leads are loading: the header works, and grey rows stand in for the list. */
  loaded: boolean
  month: string
  onMonth: (month: string) => void
  leads: Lead[] // every lead, any month
  updates: ProgressEntry[]
  me: string | null
  onOpen: (id: string) => void
  adding: boolean
  onAdd: ComponentProps<typeof AddLead>['onAdd']
  onUpdate: ComponentProps<typeof LeadList>['onUpdate']
}

const arrow = 'size-8 cursor-pointer rounded-[10px] text-muted hover:bg-soft hover:text-fg'

/** Search, the month's leads as a list, and open requests. */
export function LeadsPage({ loaded, month, onMonth, leads, updates, me, onOpen, adding, onAdd, onUpdate }: Props) {
  const [query, setQuery] = useState('')
  const [showAdd, setShowAdd] = useState(adding)

  return (
    <>
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <h1 className="m-0 text-2xl font-semibold tracking-tight">Leads</h1>
        <div className="flex items-center gap-1">
          <button aria-label="Previous month" className={arrow} onClick={() => onMonth(shiftMonth(month, -1))}>‹</button>
          <div className="min-w-[128px] text-center text-sm font-semibold">{monthLabel(month)}</div>
          <button aria-label="Next month" className={arrow} onClick={() => onMonth(shiftMonth(month, 1))}>›</button>
        </div>
        <div className="flex w-full items-center gap-3 md:ml-auto md:w-auto">
          <input
            type="search"
            aria-label="Search leads"
            placeholder="Search name, phone or town"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 rounded-full border border-line-strong bg-bg px-4 py-2 text-[13px] text-fg md:w-72 md:flex-none"
          />
          <button className="shrink-0 cursor-pointer rounded-full bg-fg px-5 py-2 text-[13px] font-semibold text-bg" aria-expanded={showAdd} onClick={() => setShowAdd((v) => !v)}>
            {showAdd ? 'Close' : 'Add lead'}
          </button>
        </div>
      </header>

      {showAdd && <AddLead startOpen month={month} onAdd={async (d) => { await onAdd(d); setShowAdd(false) }} />}

      {!loaded ? (
        <div aria-busy="true" aria-label="Loading leads">
          <div className="mt-5 flex gap-6 border-b border-line pb-2.5 text-[13px]">
            {[40, 64, 56, 72, 48].map((w) => <Bone key={w} className="h-[1em]" style={{ width: w }} />)}
          </div>
          <div className="mt-7 border-b border-fg pb-2 text-[13px]"><Bone className="h-[1em] w-24" /></div>
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-line py-[18px] md:py-[19px]">
              <Bone className="h-3.5 w-1/5" />
              <Bone className="hidden h-3.5 w-1/4 md:inline-block" />
              <Bone className="ml-auto h-3.5 w-24" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <LeadList leads={leads} monthLeads={summarize(leads, month).leads} updates={updates} query={query} me={me} onUpdate={onUpdate} onOpen={onOpen} />
          <OpenRequests leads={leads} onOpen={onOpen} />
          <HowItWorks />
        </>
      )}
    </>
  )
}
