import type { CSSProperties } from 'react'

/**
 * A grey stand-in for text or a number that is still loading, sized by the caller to match what will replace it,
 * so nothing moves when the real thing arrives. Screen readers skip it; put the loading message on the section.
 */
export function Bone({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" style={style} className={`inline-block max-w-full rounded-md bg-line align-middle motion-safe:animate-pulse ${className}`} />
}

/** Five grey lines the height of the rows they stand in for. */
export function RowBones({ className }: { className: string }) {
  return (
    <ul aria-hidden="true" className="m-0 list-none p-0">
      {[44, 60, 36, 52, 40].map((w, i) => (
        <li key={i} className={`flex justify-between gap-4 border-line ${className}`}>
          <Bone className="h-3.5" style={{ width: `${w}%` }} />
          <Bone className="h-3.5 w-14" />
        </li>
      ))}
    </ul>
  )
}
