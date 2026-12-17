import { sendTime, type ScheduledSend } from '../lib/mailchimp'

/** Emails or texts set to go out later, soonest first, with who they go to. */
export function Scheduled({ what, sends, unit, note }: { what: string; sends: ScheduledSend[]; unit: [string, string]; note?: string }) {
  if (!sends.length) return null
  return (
    <section aria-label={`Scheduled ${what}`} className="mt-4">
      <h3 className="m-0 pb-2 text-caption font-normal text-muted">
        Scheduled{note && <> · {note}</>}
      </h3>
      <ul className="m-0 list-none p-0">
        {sends.slice(0, 3).map((s) => (
          <li key={s.sendAt + s.name} className="flex items-baseline justify-between gap-4 border-t border-line py-2 text-small">
            <div className="min-w-0">
              <div className="truncate" title={s.name}>{s.name}</div>
              <div className="text-caption text-muted">{sendTime(s.sendAt)}</div>
            </div>
            <div className="shrink-0 text-caption tabular-nums text-muted">
              {s.recipients.toLocaleString('en-US')} {s.recipients === 1 ? unit[0] : unit[1]}
            </div>
          </li>
        ))}
      </ul>
      {sends.length > 3 && <p className="m-0 border-t border-line pt-2 text-caption text-muted">and {sends.length - 3} more</p>}
    </section>
  )
}
