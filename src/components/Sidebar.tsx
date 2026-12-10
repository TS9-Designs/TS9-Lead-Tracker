import type { ReactNode } from 'react'
import { Badge, Icon, type Brand, type IconName } from './Icon'
import { Logo } from './Logo'

export type View = 'home' | 'month' | 'all'

const PAGES: { view: View; label: string; icon: IconName }[] = [
  { view: 'home', label: 'Dashboard', icon: 'home' },
  { view: 'month', label: 'Leads', icon: 'user' },
  { view: 'all', label: 'All months', icon: 'calendar' },
]

// These open the platform itself until its numbers are shown here.
const MARKETING: { label: string; icon: IconName; brand: Brand; href: string }[] = [
  { label: 'Meta ads', icon: 'ad', brand: 'meta', href: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=1338333016882673' },
  { label: 'Email', icon: 'mail', brand: 'mailchimp', href: 'https://us22.admin.mailchimp.com/campaigns/' },
  { label: 'Texts', icon: 'sms', brand: 'mailchimp', href: 'https://us22.admin.mailchimp.com/sms/' },
  { label: 'Social', icon: 'share', brand: 'social', href: 'https://business.facebook.com/latest/insights' },
]

const item = 'flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[13px] font-medium no-underline'

export function Sidebar({ view, onView, children }: { view: View; onView: (v: View) => void; children: ReactNode }) {
  return (
    <aside className="flex flex-col gap-4 border-b border-line bg-soft p-3 md:w-[230px] md:shrink-0 md:border-b-0 md:border-r">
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
            className={`${item} text-fg hover:bg-line aria-[current=page]:bg-fg aria-[current=page]:text-bg`}
          >
            <Icon name={p.icon} />
            {p.label}
          </button>
        ))}
        <div className="w-full px-2.5 pb-1 pt-3 text-[11px] text-muted">Marketing</div>
        {MARKETING.map((m) => (
          <a key={m.label} href={m.href} target="_blank" rel="noreferrer" className={`${item} text-fg hover:bg-line`}>
            <Badge name={m.icon} brand={m.brand} />
            {m.label}
            <span aria-hidden className="ml-auto text-muted">↗</span>
          </a>
        ))}
      </nav>
      <div className="mt-auto flex flex-col items-start gap-2 border-t border-line px-1 pt-3 text-[13px]">{children}</div>
    </aside>
  )
}
