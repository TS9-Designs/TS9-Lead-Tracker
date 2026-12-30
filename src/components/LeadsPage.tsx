import { useState, type ComponentProps } from 'react'
import { monthLabel, shiftMonth, summarize, type Lead, type ProgressEntry } from '../lib/leads'
import { useIsPhone } from '../hooks/useIsPhone'
import { AddLead } from './AddLead'
import { HowItWorks } from './HowItWorks'
import { Icon } from './Icon'
import { LeadList } from './LeadList'
import { OpenRequests } from './OpenRequests'
import { Bone } from './Bone'
import { PageHeader } from './PageHeader'
import { RecentlyDeleted } from './RecentlyDeleted'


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

const arrow = 'size-11 cursor-pointer rounded-button text-muted hover:bg-soft hover:text-fg md:size-8'

/** Search, the month's leads as a list, and open requests. */
export function LeadsPage({ loaded, month, onMonth, leads, updates, me, onOpen, adding, onAdd, onUpdate }: Props) {
  const [query, setQuery] = useState('')
  const [showAdd, setShowAdd] = useState(adding)
  const phone = useIsPhone()

  return (
    <>
      <PageHeader
        title="Leads"
        actions={
          <>
            <label className="relative flex min-w-0 flex-1 items-center md:w-72 md:flex-none">
              <span className="pointer-events-none absolute left-3.5 text-muted" aria-hidden="true"><Icon name="search" /></span>
              <input
                type="search"
                aria-label="Search leads"
                // The full hint does not fit beside Add lead on a small phone.
                placeholder={phone ? 'Search leads' : 'Search name, phone or town'}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="field w-full min-w-0 rounded-button pl-10 pr-4"
              />
            </label>
            <button className="btn btn-primary shrink-0" aria-expanded={showAdd} onClick={() => setShowAdd((v) => !v)}>
              {showAdd ? 'Close' : 'Add lead'}
            </button>
          </>
        }
      >
        <div className="flex items-center gap-1">
          <button aria-label="Previous month" className={arrow} onClick={() => onMonth(shiftMonth(month, -1))}>‹</button>
          <div className="min-w-[128px] text-center text-body font-semibold">{monthLabel(month)}</div>
          <button aria-label="Next month" className={arrow} onClick={() => onMonth(shiftMonth(month, 1))}>›</button>
        </div>
      </PageHeader>

      {showAdd && <AddLead startOpen month={month} onAdd={async (d) => { const saved = await onAdd(d); if (saved) setShowAdd(false); return saved }} />}

      {!loaded ? (
        <div aria-busy="true" aria-label="Loading leads">
          <div className="mt-5 flex gap-6 border-b border-line pb-2.5 text-small">
            {[40, 64, 56, 72, 48].map((w) => <Bone key={w} className="h-[1em]" style={{ width: w }} />)}
          </div>
          <div className="mt-7 border-b border-fg pb-2 text-small"><Bone className="h-[1em] w-24" /></div>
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
          <RecentlyDeleted leads={leads} />
          <HowItWorks />
        </>
      )}
    </>
  )
}
