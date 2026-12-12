import { useEffect, useId, useRef, type ComponentProps } from 'react'
import type { Lead, ProgressEntry } from '../lib/leads'
import { Details } from './LeadTable'
import { ErrorBanner } from './ErrorBanner'

type DetailsProps = ComponentProps<typeof Details>

interface Props {
  lead: Lead
  entries: ProgressEntry[]
  onClose: () => void
  error: string | null
  onDismissError: () => void
  onUpdate: DetailsProps['onUpdate']
  onRemove: DetailsProps['onRemove']
  onAddUpdate: DetailsProps['onAddUpdate']
  onRemoveUpdate: DetailsProps['onRemoveUpdate']
}

/**
 * Everything about one lead, in a window over the page. The browser's own <dialog> keeps the keyboard inside it
 * and closes it on Escape; the page behind stops scrolling (index.css). It animates in and out with the page's
 * view transition, under the name "lead".
 */
export function LeadDialog({ lead, entries, onClose, error, onDismissError, onRemove, ...handlers }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const title = useId()

  useEffect(() => {
    const dialog = ref.current!
    // Put the keyboard back where it was, such as the name that was clicked, once the window closes.
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.showModal()
    // The browser would put the keyboard on the first button (Close) and ring it. Start on the window itself
    // instead: nothing is highlighted, and Tab still moves into the details.
    dialog.focus()
    return () => {
      dialog.close()
      returnTo?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={title}
      // Escape: close through the address, like the Close button, so Back stays in step.
      onCancel={(e) => { e.preventDefault(); onClose() }}
      // A click on the dimmed space around the window (the dialog itself, not its contents) closes it.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-y-auto border-0 bg-transparent p-4 text-fg outline-none backdrop:bg-black/40"
    >
      <div className="mx-auto my-8 w-full max-w-3xl overflow-hidden rounded-card border border-line bg-surface shadow-xl [view-transition-name:lead]">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <h2 id={title} className="m-0 min-w-0 text-body font-semibold">
            <span className="truncate">{lead.name}</span> <span className="font-normal text-muted">· {lead.stage}</span>
          </h2>
          <button className="cursor-pointer rounded-button px-2 py-0.5 text-muted hover:text-fg" onClick={onClose}>Close</button>
        </div>
        <Details l={lead} entries={entries} onRemove={(id) => { onRemove(id); onClose() }} {...handlers} />
      </div>
      {/* Pinned to the screen, so it shows however far down the form you are. */}
      {error && (
        <ErrorBanner
          message={error}
          onDismiss={onDismissError}
          className="fixed inset-x-4 bottom-4 mx-auto max-w-3xl bg-surface shadow-lg"
        />
      )}
    </dialog>
  )
}
