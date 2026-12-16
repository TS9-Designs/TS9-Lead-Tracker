import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useId, useRef, type ComponentProps } from 'react'
import { STAGE_COLOR, type Lead, type ProgressEntry } from '../lib/leads'
import { Details } from './LeadDetails'
import { ErrorBanner } from './ErrorBanner'
import { LeadAvatar } from './LeadAvatar'
import { Svg } from './Svg'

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
  onEditUpdate: DetailsProps['onEditUpdate']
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
  const summary = [lead.type, lead.location, lead.sizeText].filter(Boolean).join(' · ')

  // Fields save when you leave them. Leave the one you're in before the window goes, or Escape and Back
  // (the swipe back on a phone) would close it with what you typed unsaved.
  const keep = () => {
    const el = document.activeElement
    if (el instanceof HTMLElement && ref.current?.contains(el)) el.blur()
  }
  const close = () => {
    keep()
    onClose()
  }

  useEffect(() => {
    const dialog = ref.current!
    // Put the keyboard back where it was, such as the name that was clicked, once the window closes.
    const returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog.showModal()
    // Back has already changed the address, but the window is still here until the page redraws.
    window.addEventListener('popstate', keep)
    // The browser would put the keyboard on the first button (Close) and ring it. Start on the window itself
    // instead: nothing is highlighted, and Tab still moves into the details.
    dialog.focus()
    return () => {
      window.removeEventListener('popstate', keep)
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
      onCancel={(e) => { e.preventDefault(); close() }}
      // A click on the dimmed space around the window (the dialog itself, not its contents) closes it.
      onClick={(e) => e.target === e.currentTarget && close()}
      className="lead-window fixed inset-0 m-0 size-full max-h-none max-w-none overflow-y-auto border-0 bg-transparent p-0 text-fg outline-none backdrop:bg-black/50 backdrop:backdrop-blur-sm"
    >
      {/* Fills a phone's screen; a card over the page on a computer. */}
      <div className="min-h-full w-full bg-surface [view-transition-name:lead] md:mx-auto md:my-10 md:min-h-0 md:max-w-3xl md:overflow-clip md:rounded-2xl md:shadow-2xl md:ring-1 md:ring-line lg:max-w-5xl">
        {/* Stays at the top while the details scroll, so Close is always in reach. */}
        {/* Tinted with the lead's stage colour, as on the Leads page. */}
        <div
          className="sticky top-0 z-10 flex items-center gap-3 border-b border-line px-5 pb-4 pt-[max(1rem,env(safe-area-inset-top))]"
          style={{ background: `color-mix(in srgb, ${STAGE_COLOR[lead.stage]} 22%, var(--surface))` }}
        >
          <LeadAvatar name={lead.name} stage={lead.stage} className="size-11 text-body" />
          <div className="min-w-0 flex-1">
            <h2 id={title} className="m-0 truncate text-title font-semibold tracking-tight">{lead.name || '(no name)'}</h2>
            {summary && <p className="m-0 line-clamp-2 text-small text-fg/75">{summary}</p>}
          </div>
          <button
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-surface hover:text-fg md:size-9"
            aria-label="Close"
            title="Close (Esc)"
            onClick={close}
          >
            <Svg icon={faXmark} className="w-[1em] text-lead" />
          </button>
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
