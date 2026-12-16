import { faXmark } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { Svg } from './Svg'

interface Props {
  name: string
  /** null until the deletion has been recorded and so can be undone. */
  onUndo: (() => Promise<void>) | null
  onDismiss: () => void
}

/** Says a lead was deleted, with Undo. It stays until dismissed rather than on a timer, so nobody has to be quick. */
export function UndoDelete({ name, onUndo, onDismiss }: Props) {
  const [busy, setBusy] = useState(false)
  return (
    <div
      role="status"
      // Above the bar of sections that sits at the bottom of a phone.
      className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+86px)] z-40 md:bottom-4 mx-auto flex max-w-md items-center gap-1 rounded-card bg-fg py-1 pl-4 pr-1 text-bg shadow-lg"
    >
      <span className="min-w-0 flex-1 truncate text-small">{name || 'The lead'} deleted</span>
      <button
        className="min-h-11 cursor-pointer rounded-button px-4 text-small font-semibold hover:bg-bg/15 disabled:cursor-default disabled:opacity-50 md:min-h-9"
        disabled={!onUndo || busy}
        onClick={async () => {
          if (!onUndo) return
          setBusy(true)
          await onUndo()
          setBusy(false)
        }}
      >
        Undo
      </button>
      <button aria-label="Dismiss" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-bg/15 md:size-9" onClick={onDismiss}>
        <Svg icon={faXmark} className="w-[1em]" />
      </button>
    </div>
  )
}
