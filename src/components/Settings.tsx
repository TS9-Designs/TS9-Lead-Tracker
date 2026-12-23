import { useId, useState, type ReactNode } from 'react'
import type { usePush } from '../hooks/usePush'
import { SECTIONS, type Prefs, type Section } from '../hooks/usePrefs'
import type { ThemeChoice } from '../hooks/useTheme'
import { SetPassword } from './SetPassword'
import { PageHeader } from './PageHeader'

interface Props {
  prefs: Prefs
  onChange: (patch: Partial<Prefs>) => void
  theme: ThemeChoice
  onTheme: (t: ThemeChoice) => void
  email: string
  onSignOut: () => void
  push: ReturnType<typeof usePush>
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-3 border-t border-line py-6 sm:grid-cols-[180px_1fr]">
      <h2 id={id} className="m-0 text-body font-semibold">{title}</h2>
      <div className="grid min-w-0 justify-items-start gap-3 text-small">{children}</div>
    </section>
  )
}

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <span>{label}</span>
      <div className="flex gap-1" role="group" aria-label={label}>
        {options.map(([v, text]) => (
          <button
            key={v}
            aria-pressed={v === value}
            onClick={() => v !== value && onPick(v)}
            className="min-h-11 cursor-pointer rounded-button px-3 py-1 text-muted md:min-h-0 hover:text-fg aria-pressed:bg-line aria-pressed:font-semibold aria-pressed:text-fg"
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 md:min-h-0">
      {label}
      {/* A switch, as on a phone. The real checkbox lies over it, invisible, for taps, the keyboard and screen readers. */}
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer absolute inset-0 m-0 cursor-pointer opacity-0" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span
          aria-hidden="true"
          className="pointer-events-none h-7 w-12 rounded-full bg-line-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-6 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-good peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-fg peer-focus-visible:ring-offset-2 md:h-5 md:w-9 md:after:size-4 md:peer-checked:after:translate-x-4"
        />
      </span>
    </label>
  )
}

function Alerts({ push }: { push: ReturnType<typeof usePush> }) {
  const [tested, setTested] = useState(false)
  const { state, busy, error, turnOn, turnOff, test } = push
  const what = 'Get an alert on this device when someone asks you something or @’s you, does what you asked, or a client pays, even with the tracker closed.'
  return (
    <>
      {state === 'loading' && <p className="text-muted">Checking this device…</p>}
      {state === 'install' && (
        <p className="text-muted">
          {what} On an iPhone, add the tracker to your Home Screen first: in Safari, tap Share, then Add to Home Screen. Open the tracker from its new icon and come back here.
        </p>
      )}
      {state === 'unsupported' && <p className="text-muted">This browser can’t show alerts. On a phone, open the tracker in Safari or Chrome.</p>}
      {state === 'unconfigured' && <p className="text-muted">Alerts aren’t set up on the site yet.</p>}
      {state === 'blocked' && <p className="text-muted">Alerts are blocked for the tracker. Allow its notifications in this device’s settings, then come back here.</p>}
      {state === 'off' && (
        <>
          <p className="text-muted">{what}</p>
          <button className="btn" disabled={busy} onClick={() => void turnOn()}>Turn on alerts</button>
        </>
      )}
      {state === 'on' && (
        <>
          <p>On for this device.{tested && <span className="text-muted"> Test sent, it should pop up in a moment.</span>}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn" disabled={busy} onClick={() => void test().then(setTested)}>Send a test alert</button>
            <button className="btn" disabled={busy} onClick={() => void turnOff().then(() => setTested(false))}>Turn off</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
    </>
  )
}

/** Appearance, what shows on the dashboard, and the account. Saved as soon as it changes. */
export function Settings({ prefs, onChange, theme, onTheme, email, onSignOut, push }: Props) {
  const show = (s: Section, on: boolean) =>
    onChange({ hidden: on ? prefs.hidden.filter((h) => h !== s) : [...prefs.hidden, s] })

  return (
    <div className="max-w-[640px]">
      <PageHeader title="Settings" />

      <Group title="Appearance">
        <Choice label="Theme" value={theme} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'Match device']]} onPick={onTheme} />
        <Choice label="Open the tracker on" value={prefs.startView} options={[['home', 'Dashboard'], ['month', 'Leads']]} onPick={(startView) => onChange({ startView })} />
      </Group>

      <Group title="Show on dashboard">
        {(Object.keys(SECTIONS) as Section[]).map((s) => (
          <Check key={s} label={SECTIONS[s]} checked={!prefs.hidden.includes(s)} onChange={(on) => show(s, on)} />
        ))}
      </Group>

      <Group title="Phone alerts">
        <Alerts push={push} />
      </Group>

      <Group title="Account">
        <div className="break-all">Signed in as {email}</div>
        <SetPassword />
        <button className="btn" onClick={onSignOut}>Sign out</button>
      </Group>

      <p className="mt-2 text-caption text-muted">Appearance, dashboard and alert choices are saved on this device only.</p>
    </div>
  )
}
