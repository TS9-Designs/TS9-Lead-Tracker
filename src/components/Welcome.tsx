import { useSyncExternalStore, type ReactNode } from 'react'
import { greeting } from '../lib/greeting'
import { summarize, todayStr, todayYM, type Lead, type ProgressEntry } from '../lib/leads'
import { MARTIN, PEOPLE, attentionFor, firstName } from '../lib/requests'
import { useRequests } from '../lib/requestsContext'
import { Avatar } from './Avatar'
import { Icon } from './Icon'
import { MARKETING } from './marketing'
import type { View } from './Sidebar'

interface Props {
  email: string
  photo?: string
  leads: Lead[]
  updates: ProgressEntry[]
  loaded: boolean
  onView: (v: View) => void
  onOpen: (lead: Lead) => void
  onSignOut: () => void
}

const MENU: { view: View; label: string }[] = [
  { view: 'home', label: 'Home' },
  { view: 'month', label: 'Leads' },
  { view: 'all', label: 'All months' },
  { view: 'settings', label: 'Settings' },
]

const link = 'cursor-pointer text-[13px] no-underline'

const onScroll = (changed: () => void) => {
  window.addEventListener('scroll', changed, { passive: true })
  return () => window.removeEventListener('scroll', changed)
}
const useScrolled = () => useSyncExternalStore(onScroll, () => window.scrollY > 40)

const longDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

function Fact({ label, value, note, onClick }: { label: string; value: ReactNode; note: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="group min-w-0 cursor-pointer border-b border-line py-4 text-left last:border-b-0 md:border-b-0 md:border-l md:px-8 md:py-0 md:first:border-l-0 md:first:pl-0">
      <span className="block text-xs text-muted">{label}</span>
      <span className="mt-2 block truncate text-xl font-semibold group-hover:underline md:text-2xl">{value}</span>
      <span className="mt-1 block truncate text-[13px] text-muted">{note}</span>
    </button>
  )
}

/** The top of the dashboard: a greeting over one of our projects, then who to start with. */
export function Welcome({ email, photo, leads, updates, loaded, onView, onOpen, onSignOut }: Props) {
  const { requests } = useRequests()
  const scrolled = useScrolled()
  const tone = scrolled ? 'text-muted hover:text-fg aria-[current=page]:text-fg' : 'text-white/75 hover:text-white aria-[current=page]:text-white'
  const name = firstName(email)
  const today = todayStr()

  // The same list as "Needs you today" on the Leads page.
  const items = attentionFor(PEOPLE.includes(email) ? email : MARTIN, leads, updates, requests)
  const waiting = new Set(items.map((i) => i.leadId)).size
  const first = items.length ? leads.find((l) => l.id === items[0].leadId) : undefined
  const quietOnly = items.every((i) => i.kind === 'follow-up')
  const message =
    !loaded ? 'Loading your leads…'
    : waiting === 0 ? 'Nobody is waiting on you today.'
    : quietOnly ? `${waiting} ${waiting === 1 ? 'person is' : 'people are'} waiting to hear from you today.`
    : `${waiting} ${waiting === 1 ? 'lead needs' : 'leads need'} you today.`

  const call = leads
    .filter((l) => l.stage === 'Call booked' && l.callDate && l.callDate >= today)
    .sort((a, b) => a.callDate!.localeCompare(b.callDate!))[0]
  const month = summarize(leads, todayYM())

  return (
    <section aria-label="Welcome">
      {/* Stays at the top. Over the photo it has the name and who is signed in; once you scroll, just the menu. */}
      <header
        className={`fixed inset-x-0 top-0 z-30 hidden flex-wrap items-center gap-4 px-12 transition-colors md:flex ${
          scrolled ? 'justify-center border-b border-line bg-bg py-4' : 'justify-between py-7 text-white'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-7 gap-y-2">
          {!scrolled && <span className="mr-3 text-[19px] font-semibold">ts9designs</span>}
          <nav aria-label="Sections" className="flex gap-7">
            {MENU.map((m) => (
              <button key={m.view} aria-current={m.view === 'home' ? 'page' : undefined} onClick={() => onView(m.view)} className={`${link} ${tone} aria-[current=page]:font-semibold`}>
                {m.label}
              </button>
            ))}
          </nav>
          <nav aria-label="Marketing" className={`hidden gap-7 border-l pl-7 lg:flex ${scrolled ? 'border-line' : 'border-white/30'}`}>
            {MARKETING.map((m) => (
              <a key={m.label} href={m.href} target="_blank" rel="noreferrer" className={`${link} ${tone}`}>{m.label}</a>
            ))}
          </nav>
        </div>
        {!scrolled && (
          <div className="flex items-center gap-2">
            <button onClick={() => onView('profile')} aria-label="Your profile" title={email} className="flex cursor-pointer items-center gap-3 text-right">
              <span>
                <span className="block text-sm font-semibold">{name}</span>
                <span className="block text-[11px] text-white/75">Signed in</span>
              </span>
              <Avatar email={email} url={photo} className="size-10 text-sm ring-2 ring-white/80" />
            </button>
            <button aria-label="Sign out" title="Sign out" onClick={onSignOut} className="cursor-pointer rounded-lg p-1.5 text-white/75 hover:text-white">
              <Icon name="signOut" />
            </button>
          </div>
        )}
      </header>

      <div className="relative mx-4 h-[340px] overflow-hidden rounded-card bg-[#0f172a] md:mx-0 md:h-[72svh] md:min-h-[460px] md:rounded-none">
        <img src="/login.webp" alt="" className="absolute inset-0 size-full object-cover object-[45%_50%]" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,12,24,0.72)_0%,rgba(8,12,24,0.12)_30%,rgba(8,12,24,0.3)_55%,rgba(8,12,24,0.85)_100%)]" />

        <div className="absolute inset-x-5 bottom-6 text-white md:inset-x-12 md:bottom-12">
          <h1 className="m-0 text-[34px] font-semibold leading-[1.15] tracking-tight md:text-[clamp(40px,5vw,72px)]">
            {greeting()}, {name}.
          </h1>
          <p className="m-0 mt-2 text-base font-light md:mt-3 md:text-2xl">{message}</p>
        </div>
      </div>

      {loaded && (
        <div className="mx-6 grid md:mx-12 md:grid-cols-3 md:border-b md:border-line md:py-8">
          <Fact
            label="Start with"
            value={first ? first.name || '(no name)' : 'All caught up'}
            note={first ? items[0].text : 'See every lead'}
            onClick={() => (first ? onOpen(first) : onView('month'))}
          />
          <Fact
            label="Next call"
            value={call ? (call.callDate === today ? 'Today' : longDate(call.callDate!)) : 'None booked'}
            note={call ? [call.name, call.type].filter(Boolean).join(', ') : 'See every lead'}
            onClick={() => (call ? onOpen(call) : onView('month'))}
          />
          <Fact
            label="This month"
            value={`${month.leads.length} new ${month.leads.length === 1 ? 'lead' : 'leads'}`}
            note={`${month.calls} ${month.calls === 1 ? 'call' : 'calls'} booked, ${month.clients} paid`}
            onClick={() => onView('month')}
          />
        </div>
      )}
    </section>
  )
}
