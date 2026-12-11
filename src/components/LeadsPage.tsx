import { useState, type ComponentProps } from 'react'
import { monthLabel, shiftMonth, summarize, type Lead, type ProgressEntry } from '../lib/leads'
import { AddLead } from './AddLead'
import { HowItWorks } from './HowItWorks'
import { LeadDialog } from './LeadDialog'
import { LeadList } from './LeadList'
import { OpenRequests } from './OpenRequests'

type DialogProps = ComponentProps<typeof LeadDialog>

interface Props {
  month: string
  onMonth: (month: string) => void
  leads: Lead[] // every lead, any month
  updates: ProgressEntry[]
  me: string | null
  openId: string | null
  onOpen: (id: string | null) => void
  adding: boolean
  onAdd: ComponentProps<typeof AddLead>['onAdd']
  onUpdate: DialogProps['onUpdate']
  onRemove: DialogProps['onRemove']
  onAddUpdate: DialogProps['onAddUpdate']
  onRemoveUpdate: DialogProps['onRemoveUpdate']
}

const arrow = 'size-8 cursor-pointer rounded-[10px] text-muted hover:bg-soft hover:text-fg'

/** Search, the month's leads as a list, and open requests. */
export function LeadsPage({ month, onMonth, leads, updates, me, openId, onOpen, adding, onAdd, ...handlers }: Props) {
  const [query, setQuery] = useState('')
  const [showAdd, setShowAdd] = useState(adding)
  const open = leads.find((l) => l.id === openId) ?? null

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

      <LeadList leads={leads} monthLeads={summarize(leads, month).leads} updates={updates} query={query} me={me} onUpdate={handlers.onUpdate} onOpen={onOpen} />
      <OpenRequests leads={leads} onOpen={onOpen} />
      <HowItWorks />

      {open && <LeadDialog lead={open} entries={updates.filter((u) => u.leadId === open.id)} onClose={() => onOpen(null)} {...handlers} />}
    </>
  )
}
