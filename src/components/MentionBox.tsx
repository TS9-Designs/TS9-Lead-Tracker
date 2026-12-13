import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { typingMention, type Person } from '../lib/mentions'

interface Props {
  label: string
  placeholder?: string
  value: string
  onChange: (value: string) => void
  /** Ctrl or ⌘ + Enter. */
  onSubmit: () => void
  /** Escape, when no list of people is open. */
  onCancel?: () => void
  /** Who can be mentioned. */
  people: Person[]
  autoFocus?: boolean
  /** The buttons under the text. */
  children: ReactNode
}

/** A text box where typing @ offers the team, like a comment box in Jira. */
export function MentionBox({ label, placeholder, value, onChange, onSubmit, onCancel, people, autoFocus, children }: Props) {
  const id = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  const [typing, setTyping] = useState<{ start: number; query: string } | null>(null)
  const [pick, setPick] = useState(0)
  const matches = typing ? people.filter((p) => p.name.toLowerCase().startsWith(typing.query.toLowerCase())) : []
  const choosing = matches.length > 0
  const active = Math.min(pick, matches.length - 1)

  // Put the caret after a chosen name as soon as it is in the box, before the next key lands.
  // Opened by pressing Edit: start with the caret at the end of the text.
  const caretAt = useRef<number | null>(autoFocus ? value.length : null)
  useLayoutEffect(() => {
    if (caretAt.current === null || !box.current) return
    box.current.focus()
    box.current.setSelectionRange(caretAt.current, caretAt.current)
    caretAt.current = null
  })

  function choose(p: Person) {
    if (!typing) return
    const end = typing.start + 1 + typing.query.length
    onChange(`${value.slice(0, typing.start)}@${p.name} ${value.slice(end)}`)
    caretAt.current = typing.start + p.name.length + 2
    setTyping(null)
  }

  return (
    <div className="rounded-card border border-line-strong bg-surface focus-within:border-accent">
      <textarea
        ref={box}
        className="block min-h-12 w-full resize-none bg-transparent px-3 pt-2.5 text-body text-fg outline-none placeholder:text-muted"
        rows={2}
        aria-label={label}
        aria-autocomplete="list"
        aria-controls={choosing ? `${id}-list` : undefined}
        aria-activedescendant={choosing ? `${id}-${active}` : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setTyping(typingMention(e.target.value, e.target.selectionStart))
          setPick(0)
        }}
        onSelect={(e) => setTyping(typingMention(e.currentTarget.value, e.currentTarget.selectionStart))}
        onBlur={() => setTyping(null)}
        onKeyDown={(e) => {
          if (choosing) {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setPick((active + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length)
              return
            }
            if ((e.key === 'Enter' && !e.metaKey && !e.ctrlKey) || e.key === 'Tab') {
              e.preventDefault()
              choose(matches[active])
              return
            }
          }
          if (e.key === 'Escape' && (choosing || onCancel)) {
            // Close the list or stop editing, not the lead window.
            e.preventDefault()
            e.stopPropagation()
            if (choosing) setTyping(null)
            else onCancel?.()
            return
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onSubmit()
        }}
      />
      {choosing && (
        <ul id={`${id}-list`} role="listbox" aria-label="People to mention" className="mx-2 mb-1 grid gap-0.5 rounded-control border border-line bg-surface p-1 shadow-sm">
          {matches.map((p, i) => (
            <li
              key={p.email}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`cursor-pointer rounded-control px-2.5 py-1.5 text-small ${i === active ? 'bg-accent-soft font-medium text-fg' : 'text-muted'}`}
              onMouseDown={(e) => {
                e.preventDefault()
                choose(p)
              }}
            >
              @{p.name}
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-end gap-3 px-2 pb-2">{children}</div>
    </div>
  )
}
