import type { ReactNode } from 'react'
import { money, needsFollowUp, summarize, todayStr, todayYM, type Lead, type ProgressEntry } from '../lib/leads'
import { firstName } from '../lib/requests'
import { capturedLabel, shortDate } from './LeadTable'
import { Icon, type IconName } from './Icon'
import { MailchimpPanel } from './MailchimpPanel'

interface Props {
  leads: Lead[]
  updates: ProgressEntry[]
  me: string | null
  onOpen: (lead: Lead) => void
  onAdd: () => void
  onSeeLeads: () => void
}

const card = 'min-w-0 rounded-card border border-line bg-surface p-4'
const arrived = (l: Lead) => l.capturedAt ?? `${l.leadDate}T00:00`

const greeting = (hour: number) => (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening')

function Stat({ icon, label, value, note }: { icon: IconName; label: string; value: ReactNode; note: string }) {
  return (
    <div className={card}>
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <span className="grid size-8 place-items-center rounded-lg border border-line"><Icon name={icon} /></span>
        {label}
      </div>
      <div className="mt-3 text-[30px] font-semibold leading-none tabular-nums">{value}</div>
      <div className="mt-2 text-xs text-muted">{note}</div>
    </div>
  )
}

function Tile({ icon, color, title, text }: { icon: IconName; color: string; title: string; text: string }) {
  return (
    <>
      <span className="grid h-24 place-items-center rounded-[10px] bg-soft">
        <span className="grid size-12 place-items-center rounded-[14px] text-[#262629]" style={{ background: color }}>
          <Icon name={icon} size={22} />
        </span>
      </span>
      <span className="mt-3 block text-sm font-semibold">{title}</span>
      <span className="mt-1 block text-xs text-muted">{text}</span>
    </>
  )
}

function Row({ icon, title, detail, onClick }: { icon: IconName; title: string; detail: string; onClick: () => void }) {
  return (
    <li>
      <button onClick={onClick} className="flex w-full cursor-pointer items-center gap-3 rounded-[10px] border border-line p-3 text-left hover:border-line-strong">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-soft"><Icon name={icon} /></span>
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold">{title || '(no name)'}</span>
          <span className="block truncate text-xs text-muted">{detail}</span>
        </span>
      </button>
    </li>
  )
}

/** The first screen: this month at a glance, the three things people do most, and what is new or coming up. */
export function Overview({ leads, updates, me, onOpen, onAdd, onSeeLeads }: Props) {
  const today = todayStr()
  const month = summarize(leads, todayYM())
  const fromMeta = month.leads.filter((l) => l.source === 'Meta lead ad').length
  const waiting = needsFollowUp(leads, updates, today)
  const calls = leads
    .filter((l) => l.callDate && l.callDate >= today && l.stage !== 'Lost')
    .sort((a, b) => a.callDate!.localeCompare(b.callDate!))
  const latest = [...leads].sort((a, b) => arrived(b).localeCompare(arrived(a))).slice(0, 5)
  const name = me ? firstName(me) : ''
  const tile = `${card} block cursor-pointer text-left no-underline hover:border-line-strong`

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 text-2xl font-semibold tracking-tight">{greeting(new Date().getHours())}{name && `, ${name}`}</h1>
          <p className="mt-1 text-[13px] text-muted">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
        <button className="btn btn-primary !py-2.5" onClick={onAdd}>Add lead</button>
      </header>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3.5">
        <Stat icon="user" label="New leads" value={month.leads.length} note={`This month, ${fromMeta} from Meta ads`} />
        <Stat icon="clock" label="To follow up" value={waiting.length} note="Leads that have gone quiet" />
        <Stat icon="calendar" label="Calls coming up" value={calls.length} note="From today on" />
        <Stat icon="money" label="Fees received" value={money(month.fees)} note={`This month, bonus ${money(month.bonus)}`} />
      </section>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3.5">
        <button className={tile} onClick={onAdd}>
          <Tile icon="user" color="#c9cbf7" title="Add a lead" text="Put a call or walk-in on the board." />
        </button>
        <a className={tile} href="https://us22.admin.mailchimp.com/campaigns/" target="_blank" rel="noreferrer">
          <Tile icon="mail" color="#fcd3a9" title="Write an email" text="Opens your Mailchimp campaigns." />
        </a>
        <a className={tile} href="https://us22.admin.mailchimp.com/sms/" target="_blank" rel="noreferrer">
          <Tile icon="sms" color="#a9dfc7" title="Send a text" text="Opens Mailchimp SMS." />
        </a>
      </section>

      <section className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-3.5">
        <div className={card}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="m-0 text-[15px] font-semibold">Latest leads</h2>
            <button className="cursor-pointer text-xs text-muted hover:text-fg" onClick={onSeeLeads}>View all</button>
          </div>
          {latest.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted">No leads yet.</p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {latest.map((l) => (
                <Row key={l.id} icon="user" title={l.name} detail={`${l.source} · ${l.capturedAt ? capturedLabel(l.capturedAt) : shortDate(l.leadDate)}`} onClick={() => onOpen(l)} />
              ))}
            </ul>
          )}
        </div>
        <div className={card}>
          <h2 className="m-0 text-[15px] font-semibold">Coming up</h2>
          {calls.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted">No calls booked.</p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {calls.slice(0, 5).map((l) => (
                <Row key={l.id} icon="calendar" title={l.name} detail={l.callDate === today ? 'Call today' : `Call on ${shortDate(l.callDate!)}`} onClick={() => onOpen(l)} />
              ))}
            </ul>
          )}
        </div>
      </section>

      <MailchimpPanel />
    </div>
  )
}
