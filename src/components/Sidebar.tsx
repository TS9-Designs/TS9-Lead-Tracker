import { Icon, type IconName } from './Icon'
import { Logo } from './Logo'

export type View = 'home' | 'month' | 'all' | 'profile' | 'settings'

const PAGES: { view: View; label: string; icon: IconName }[] = [
  { view: 'home', label: 'Dashboard', icon: 'home' },
  { view: 'month', label: 'Leads', icon: 'leads' },
  { view: 'all', label: 'All months', icon: 'calendar' },
  { view: 'profile', label: 'Profile', icon: 'profile' },
  { view: 'settings', label: 'Settings', icon: 'settings' },
]

// These open the platform itself; their numbers are on the dashboard.
const MARKETING: { label: string; icon: IconName; href: string }[] = [
  { label: 'Meta ads', icon: 'meta', href: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=1338333016882673' },
  { label: 'Email', icon: 'mailchimp', href: 'https://us22.admin.mailchimp.com/campaigns/' },
  { label: 'Texts', icon: 'sms', href: 'https://us22.admin.mailchimp.com/sms/' },
]

const item = 'flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[13px] font-medium text-fg no-underline hover:bg-line'

/** Stays in place while the page scrolls. */
export function Sidebar({ view, onView }: { view: View; onView: (v: View) => void }) {
  return (
    <aside className="flex flex-col gap-4 border-b border-line bg-soft p-3 md:sticky md:top-0 md:h-screen md:w-[230px] md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
      <div className="flex items-center gap-2.5 px-2.5 pt-2 text-[17px] font-semibold">
        <Logo className="h-8 w-9 text-fg" />
        ts9
      </div>
      <nav aria-label="Sections" className="flex flex-wrap gap-0.5 md:flex-col">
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
    </aside>
  )
}
