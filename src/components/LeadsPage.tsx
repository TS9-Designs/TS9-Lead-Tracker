import type { ComponentProps } from 'react'
import { monthLabel, shiftMonth, summarize } from '../lib/leads'
import type { LeadRequest } from '../lib/requests'
import { AddLead } from './AddLead'
import { Board } from './Board'
import { Dashboard } from './Dashboard'
import { HowItWorks } from './HowItWorks'
import { OpenRequests } from './OpenRequests'

type BoardProps = ComponentProps<typeof Board>

interface Props extends BoardProps {
  month: string
  onMonth: (month: string) => void
  requests: LeadRequest[]
  adding: boolean
  onAdd: ComponentProps<typeof AddLead>['onAdd']
}

const arrow = 'size-8 cursor-pointer rounded-[10px] text-muted hover:bg-soft hover:text-fg'

/** One month of leads: what needs doing, the pipeline, and open requests. `leads` is every lead, any month. */
export function LeadsPage({ month, onMonth, requests, adding, onAdd, ...board }: Props) {
  const summary = summarize(board.leads, month)
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="m-0 text-2xl font-semibold tracking-tight">Leads</h1>
        <div className="flex items-center gap-1">
          <button aria-label="Previous month" className={arrow} onClick={() => onMonth(shiftMonth(month, -1))}>‹</button>
          <div className="min-w-[136px] text-center text-sm font-semibold">{monthLabel(month)}</div>
          <button aria-label="Next month" className={arrow} onClick={() => onMonth(shiftMonth(month, 1))}>›</button>
        </div>
      </header>
      <Dashboard month={month} leads={board.leads} summary={summary} updates={board.updates} requests={requests} me={board.me} onOpen={board.onOpen} />
      <AddLead key={adding ? 'adding' : 'closed'} startOpen={adding} month={month} onAdd={onAdd} />
      <Board {...board} leads={summary.leads} />
      <OpenRequests leads={board.leads} onOpen={board.onOpen} />
      <HowItWorks />
    </>
  )
}
