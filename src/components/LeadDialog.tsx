import { useEffect, type ComponentProps } from 'react'
import type { Lead, ProgressEntry } from '../lib/leads'
import { Details } from './LeadTable'

type DetailsProps = ComponentProps<typeof Details>

interface Props {
  lead: Lead
  entries: ProgressEntry[]
  onClose: () => void
  onUpdate: DetailsProps['onUpdate']
  onRemove: DetailsProps['onRemove']
  onAddUpdate: DetailsProps['onAddUpdate']
  onRemoveUpdate: DetailsProps['onRemoveUpdate']
}

/** Everything about one lead, in a window over the page. */
export function LeadDialog({ lead, entries, onClose, onRemove, ...handlers }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Details for ${lead.name}`}
        className="my-8 w-full max-w-3xl overflow-hidden rounded-card border border-line bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0 font-semibold"><span className="truncate">{lead.name}</span> <span className="font-normal text-muted">· {lead.stage}</span></div>
          <button className="cursor-pointer rounded-lg px-2 py-0.5 text-muted hover:text-fg" onClick={onClose}>Close</button>
        </div>
        <Details l={lead} entries={entries} onRemove={(id) => { onRemove(id); onClose() }} {...handlers} />
      </div>
    </div>
  )
}
