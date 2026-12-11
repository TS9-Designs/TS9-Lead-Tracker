import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import { MARKETING } from './marketing'

export type View = 'home' | 'month' | 'all' | 'profile' | 'settings'

const PAGES: { view: View; label: string; icon: IconName }[] = [
  { view: 'home', label: 'Dashboard', icon: 'home' },
  { view: 'month', label: 'Leads', icon: 'leads' },
  { view: 'all', label: 'All months', icon: 'calendar' },
  { view: 'profile', label: 'Profile', icon: 'profile' },
  { view: 'settings', label: 'Settings', icon: 'settings' },
]

const item = 'flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[13px] font-medium text-fg no-underline hover:bg-line'

// Shorter names for the phone's tab bar. The profile opens from the photo at the top, so it has no tab.
const TABS: { view: View; short: string }[] = [
  { view: 'home', short: 'Home' },
  { view: 'month', short: 'Leads' },
  { view: 'all', short: 'Months' },
  { view: 'settings', short: 'Settings' },
]

interface Props {
  view: View
  onView: (v: View) => void
  /** Who is signed in: at the top on a phone, at the bottom of the sidebar on a computer. */
  account: ReactNode
  /** A short summary under the menu, on a computer only. */
  summary?: ReactNode
  /** The dashboard has its menu across the top, so no sidebar there. The phone's bars stay. */
  noAside?: boolean
}

/** A sidebar that stays in place on a computer; on a phone, the date and your photo on top and a floating tab bar. */
export function Sidebar({ view, onView, account, summary, noAside = false }: Props) {
  return (
    <>
    <header className="flex items-center justify-between gap-2 px-6 pt-4 md:hidden">
      <div className="text-xs text-muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</div>
      {account}
    </header>

    <nav aria-label="Sections" className="fixed inset-x-5 bottom-[calc(env(safe-area-inset-bottom)+14px)] z-20 flex justify-between rounded-full bg-fg p-2 shadow-lg md:hidden">
      {TABS.map((p) => (
        <button
          key={p.view}
          aria-current={view === p.view ? 'page' : undefined}
          onClick={() => onView(p.view)}
          className="min-h-11 cursor-pointer rounded-full px-4 text-xs text-bg/75 aria-[current=page]:bg-bg aria-[current=page]:font-semibold aria-[current=page]:text-fg"
        >
          {p.short}
        </button>
      ))}
    </nav>

    {!noAside && (
    <aside className="sticky top-0 hidden h-screen w-[230px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-line bg-soft p-3 md:flex">
      <div className="flex items-center gap-2.5 px-2.5 pt-2 text-[17px] font-semibold">
        <Logo className="h-8 w-9 text-fg" />
        ts9designs
      </div>
      <nav aria-label="Sections" className="flex flex-col gap-0.5">
        {PAGES.map((p) => (
          <button
            key={p.view}
            aria-current={view === p.view ? 'page' : undefined}
            onClick={() => onView(p.view)}
            className={`${item} aria-[current=page]:bg-line aria-[current=page]:font-semibold`}
          >
            <Icon name={p.icon} />
            {p.label}
          </button>
        ))}
        <div className="w-full px-2.5 pb-1 pt-3 text-[11px] text-muted">Marketing</div>
        {MARKETING.map((m) => (
          <a key={m.label} href={m.href} target="_blank" rel="noreferrer" className={item}>
            <Icon name={m.icon} />
            {m.label}
          </a>
        ))}
      </nav>
      {summary}
      <div className="mt-auto border-t border-line pt-3 [&>div]:justify-between">{account}</div>
    </aside>
    )}
    </>
  )
}
