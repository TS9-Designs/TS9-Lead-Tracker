import type { CSSProperties } from 'react'

/**
 * A grey stand-in for text or a number that is still loading, sized by the caller to match what will replace it,
 * so nothing moves when the real thing arrives. Screen readers skip it; put the loading message on the section.
 */
export function Bone({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden="true" style={style} className={`inline-block max-w-full rounded-md bg-line align-middle motion-safe:animate-pulse ${className}`} />
}
