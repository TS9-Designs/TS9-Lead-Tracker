import type { CSSProperties } from 'react'
import { STAGE_COLOR, type Stage } from '../lib/leads'

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'

/** A lead's initials, ringed in its stage colour. Pass the size as a class. */
export function LeadAvatar({ name, stage, className = 'size-8 text-caption' }: { name: string; stage: Stage; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full bg-surface font-semibold text-fg ring-2 ${className}`}
      style={{ '--tw-ring-color': STAGE_COLOR[stage] } as CSSProperties}
    >
      {initials(name)}
    </span>
  )
}
