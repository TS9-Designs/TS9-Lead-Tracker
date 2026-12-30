import { faBell } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { money } from '../lib/leads'
import { isNew, unreadCount, type Notice } from '../lib/notifications'
import { navigate } from '../lib/router'
import { useNameOf } from '../lib/team'
import { Avatar } from './Avatar'
import { Link } from './Link'
import { Svg } from './Svg'

interface Props {
  notices: Notice[]
  seenAt: string | null
  onSeen: (newest?: string) => void
  onOpen: (leadId: string) => void
  photos: Record<string, string>
  /** Point to Settings when alerts could be on for this device but aren't. */
  offerAlerts?: boolean
}

function ago(iso: string, now: number) {
  const m = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 24 * 60) return `${Math.floor(m / 60)} h ago`
  const d = Math.floor(m / (24 * 60))
  return d === 1 ? 'yesterday' : `${d} days ago`
}

/** A bell with how many came in since you last looked. Opening it lists them and counts them as read. */
export function Notifications({ notices, seenAt, onSeen, onOpen, photos, offerAlerts }: Props) {
  const nameOf = useNameOf()
  const [open, setOpen] = useState(false)
  // Kept from when the list opened, so what was new stays marked while you read it.
  const [since, setSince] = useState<string | null>(null)
  const [now, setNow] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const unread = unreadCount(notices, seenAt)

  useEffect(() => {
    if (open && unread > 0) onSeen(notices[0]?.at)
  }, [open, unread, onSeen, notices])

  useEffect(() => {
    if (!open) return
    panel.current?.focus()
    const close = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panel.current?.contains(t) && !button.current?.contains(t)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  const toggle = () => {
    if (!open) {
      setSince(seenAt)
      setNow(Date.now())
    }
    setOpen(!open)
  }
  return (
    <div className="relative">
      <button
        ref={button}
        className="relative grid size-11 cursor-pointer place-items-center rounded-full text-muted hover:bg-line md:size-10 hover:text-fg aria-expanded:bg-line aria-expanded:text-fg"
        aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'}
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        <Svg icon={faBell} className="w-4" />
        {unread > 0 && (
          <span aria-hidden className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-danger px-1 text-[11px] font-semibold leading-none text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {/* Drawn on the page itself: inside the sticky sidebar, the dashboard's picture would cover it. */}
      {open && createPortal(
        <div
          ref={panel}
          id={id}
          role="region"
          aria-label="Notifications"
          tabIndex={-1}
          className="fixed inset-x-3 top-16 z-30 flex max-h-[70vh] flex-col overflow-hidden rounded-card border border-line bg-surface shadow-lg outline-none md:left-[238px] md:right-auto md:top-4 md:w-[380px] md:max-h-[80vh]"
        >
          <h2 className="border-b border-line px-4 py-3 text-body font-semibold">Notifications</h2>
          {notices.length === 0 ? (
            <p className="px-4 py-6 text-small text-muted">Nothing yet. You'll hear here when someone @'s you, asks you something or a client pays.</p>
          ) : (
            <ul className="overflow-y-auto">
              {notices.map((n) => {
                const fresh = isNew(n, since)
                const who = nameOf(n.from)
                return (
                  <li key={n.id} className="border-b border-line last:border-0">
                    <button
                      className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left text-small hover:bg-soft ${fresh ? 'bg-accent-soft' : ''}`}
                      onClick={() => {
                        setOpen(false)
                        // A payout belongs to no lead: it opens the Bonus page.
                        if (n.leadId) onOpen(n.leadId)
                        else navigate('/bonus')
                      }}
                    >
                      {n.kind === 'payment' || n.kind === 'payout' || n.kind === 'payout-recorded' ? (
                        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-good/15 text-body">{n.kind === 'payment' ? '💸' : '💰'}</span>
                      ) : (
                        <Avatar email={n.from} url={photos[n.from.toLowerCase()]} className="size-8 text-caption" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block">
                          {n.kind === 'payout' ? (
                            <><b className="font-semibold">{who}</b> paid your bonus: <b className="font-semibold">{money(n.amount ?? 0)}</b></>
                          ) : n.kind === 'payout-recorded' ? (
                            <><b className="font-semibold">{who}</b> recorded a bonus payout: <b className="font-semibold">{money(n.amount ?? 0)}</b></>
                          ) : n.kind === 'payment' ? (
                            <><b className="font-semibold">{n.leadName}</b> paid <b className="font-semibold">{money(n.amount ?? 0)}</b></>
                          ) : n.kind === 'done' ? (
                            <><b className="font-semibold">{who}</b> did your request on <b className="font-semibold">{n.leadName}</b></>
                          ) : (
                            <><b className="font-semibold">{who}</b> asked you about <b className="font-semibold">{n.leadName}</b></>
                          )}
                        </span>
                        {n.body && <span className="mt-0.5 line-clamp-2 block text-muted">{n.body}</span>}
                        <span className="mt-0.5 block text-caption text-muted">
                          {n.kind === 'payment' && `Logged by ${who} · `}
                          {ago(n.at, now)}
                          {fresh && <span className="sr-only">, new</span>}
                        </span>
                      </span>
                      {fresh && <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {offerAlerts && (
            <Link href="/settings" className="border-t border-line px-4 py-3 text-small font-medium text-fg hover:bg-soft max-md:py-3.5" onClick={() => setOpen(false)}>
              Get these as alerts on your phone →
            </Link>
          )}
        </div>,
        document.body,
      )}
    </div>
  )
}
