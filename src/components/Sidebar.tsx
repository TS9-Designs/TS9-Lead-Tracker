import type { ReactNode } from 'react'
import { useToday } from '../hooks/useToday'
import { longDate } from '../lib/dates'
import { pathFor, type Page } from '../lib/router'
import { Link } from './Link'
import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'
import { MARKETING } from './marketing'

/** Every page, named the same in the sidebar and the phone's tab bar. */
const PAGES: { page: Page; label: string; icon: IconName; tab: boolean; short?: string }[] = [
  // Five tabs only fit a phone with the shorter name.
  { page: 'home', label: 'Dashboard', icon: 'home', tab: true, short: 'Home' },
  { page: 'leads', label: 'Leads', icon: 'leads', tab: true },
  { page: 'months', label: 'Months', icon: 'calendar', tab: true },
  { page: 'activity', label: 'Activity', icon: 'activity', tab: true },
  // On a phone the bonus card on Home links to it.
  { page: 'bonus', label: 'Bonus', icon: 'bonus', tab: false },
  // Phones reach it from the tab bar once there are fewer pages; for now it is a sidebar page.
  { page: 'replies', label: 'Replies', icon: 'sms', tab: false },
  { page: 'website', label: 'Website', icon: 'chart', tab: false },
  { page: 'competitors', label: 'Competitors', icon: 'compare', tab: false },
  // On a phone the profile opens from the photo at the top, so it has no tab.
  { page: 'profile', label: 'Profile', icon: 'profile', tab: false },
  { page: 'settings', label: 'Settings', icon: 'settings', tab: true },
]

const item = 'flex cursor-pointer items-center gap-2.5 rounded-control px-2.5 py-2 text-small font-medium text-fg no-underline hover:bg-line'

interface Props {
  page: Page
  /** Who is signed in: at the top on a phone, at the bottom of the sidebar on a computer. */
  account: ReactNode
  /** A short summary under the menu, on a computer only. */
  summary?: ReactNode
  /** The notifications bell: by your photo on a phone, by the name at the top of the sidebar on a computer. */
  bell?: ReactNode
  /** A count shown beside a page's name, such as replies waiting. */
  counts?: Partial<Record<Page, number>>
}

/** A sidebar that stays in place on a computer, on every page; on a phone, the date and your photo on top and a floating tab bar. */
export function Sidebar({ page, account, summary, bell, counts }: Props) {
  const current = (p: Page) => (p === page ? 'page' : undefined)
  const today = useToday()

  return (
    <>
      <header className="flex items-center justify-between gap-2 px-6 pt-4 md:hidden">
        <div className="text-caption text-muted">{longDate(today)}</div>
        <div className="flex items-center gap-1">
          {bell}
          {account}
        </div>
      </header>

      <nav aria-label="Sections" className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-20 flex justify-between rounded-full bg-fg p-1.5 shadow-lg min-[400px]:inset-x-5 md:hidden">
        {PAGES.filter((p) => p.tab).map((p) => (
          <Link
            key={p.page}
            href={pathFor(p.page)}
            aria-current={current(p.page)}
            className="flex min-h-11 min-w-0 flex-1 items-center justify-center rounded-full px-0.5 text-caption text-bg/75 no-underline aria-[current=page]:bg-bg aria-[current=page]:font-semibold aria-[current=page]:text-fg"
          >
            {p.short ?? p.label}
          </Link>
        ))}
      </nav>

      <aside className="sticky top-0 hidden h-screen w-[230px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-line bg-soft p-3 md:flex">
        <div className="flex items-center justify-between gap-1 pt-2">
          <Link href="/" className="flex items-center gap-2.5 px-2.5 text-heading font-semibold text-fg no-underline">
            <Logo className="h-8 w-9 text-fg" />
            ts9designs
          </Link>
          {bell}
        </div>
        <nav aria-label="Sections" className="flex flex-col gap-0.5">
          {PAGES.map((p) => (
            <Link key={p.page} href={pathFor(p.page)} aria-current={current(p.page)} className={`${item} aria-[current=page]:bg-line aria-[current=page]:font-semibold`}>
              <Icon name={p.icon} />
              {p.label}
              {!!counts?.[p.page] && <span className="ml-auto rounded-full bg-fg px-1.5 text-caption font-semibold text-bg">{counts[p.page]}</span>}
            </Link>
          ))}
          <div className="w-full px-2.5 pb-1 pt-3 text-caption text-muted">Marketing</div>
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
    </>
  )
}
