import type { ReactNode } from 'react'
import { SECTIONS, type Prefs, type Section } from '../hooks/usePrefs'
import type { Theme } from '../hooks/useTheme'
import { SetPassword } from './SetPassword'

interface Props {
  prefs: Prefs
  onChange: (patch: Partial<Prefs>) => void
  theme: Theme
  onToggleTheme: () => void
  email: string
  onSignOut: () => void
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t border-line py-6 sm:grid-cols-[180px_1fr]">
      <h2 className="m-0 text-sm font-semibold">{title}</h2>
      <div className="grid min-w-0 justify-items-start gap-3 text-[13px]">{children}</div>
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
            className="cursor-pointer rounded-lg px-3 py-1 text-muted hover:text-fg aria-pressed:bg-line aria-pressed:font-semibold aria-pressed:text-fg"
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
    <label className="flex w-full cursor-pointer items-center justify-between gap-3">
      {label}
      <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Appearance, what shows on the dashboard, and the account. Saved as soon as it changes. */
export function Settings({ prefs, onChange, theme, onToggleTheme, email, onSignOut }: Props) {
  const show = (s: Section, on: boolean) =>
    onChange({ hidden: on ? prefs.hidden.filter((h) => h !== s) : [...prefs.hidden, s] })

  return (
    <div className="max-w-[640px]">
      <h1 className="m-0 mb-6 text-2xl font-semibold tracking-tight">Settings</h1>

      <Group title="Appearance">
        <Choice label="Theme" value={theme} options={[['light', 'Light'], ['dark', 'Dark']]} onPick={onToggleTheme} />
        <Choice label="Open the tracker on" value={prefs.startView} options={[['home', 'Dashboard'], ['month', 'Leads']]} onPick={(startView) => onChange({ startView })} />
        <Check label="Compact cards on the board" checked={prefs.compactCards} onChange={(compactCards) => onChange({ compactCards })} />
      </Group>

      <Group title="Show on dashboard">
        {(Object.keys(SECTIONS) as Section[]).map((s) => (
          <Check key={s} label={SECTIONS[s]} checked={!prefs.hidden.includes(s)} onChange={(on) => show(s, on)} />
        ))}
      </Group>

      <Group title="Account">
        <div className="break-all">Signed in as {email}</div>
        <SetPassword />
        <button className="btn" onClick={onSignOut}>Sign out</button>
      </Group>

      <p className="mt-2 text-xs text-muted">Appearance and dashboard choices are saved on this device only.</p>
    </div>
  )
}
