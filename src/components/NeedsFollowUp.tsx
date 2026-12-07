import { useState } from 'react'
import { LeadRow } from './LeadTable'
import { needsFollowUp, type Lead, type ProgressEntry } from '../lib/leads'

interface Props {
  leads: Lead[]
  updates: ProgressEntry[]
  onUpdate: (id: string, patch: Partial<Lead>) => void
  onRemove: (id: string) => void
  onAddUpdate: (leadId: string, body: string) => Promise<void>
  onRemoveUpdate: (id: string) => void
}

/** Every open lead that has gone quiet, whatever month it came in. */
export function NeedsFollowUp({ leads, updates, ...handlers }: Props) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set())
  const items = needsFollowUp(leads, updates)
  const toggle = (id: string) =>
    setOpenIds((cur) => {
      const n = new Set(cur)
      if (!n.delete(id)) n.add(id)
      return n
    })
  return (
    <section className="mt-6 min-w-0" aria-labelledby="follow-up-title">
      <div className="mb-2">
        <h2 id="follow-up-title" className="text-[15px] font-semibold">
          Needs follow-up ({items.length})
        </h2>
        <div className="text-xs text-muted">
          New and contacted leads quiet for 3 days, proposals quiet for 7, and calls with nothing logged since. Add an update to clear one.
        </div>
      </div>
      <div className="rounded-card border border-line bg-surface">
        {items.length === 0 ? (
          <div className="px-4 py-5 text-center text-muted">Nobody is waiting on a follow-up.</div>
        ) : (
          <ul>
            {items.map(({ lead }) => (
              <LeadRow
                key={lead.id}
                l={lead}
                entries={updates.filter((u) => u.leadId === lead.id)}
                open={openIds.has(lead.id)}
                toggle={() => toggle(lead.id)}
                showReason
                {...handlers}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
