import { Logo } from './Logo'

/**
 * What shows while sign-in is being checked, the same screen for every step so there are no blank flashes.
 * It only fades in after a moment, so a quick check shows nothing at all.
 */
export function Splash() {
  return (
    <div role="status" className="fixed inset-0 grid place-items-center bg-bg">
      <div className="flex animate-[appear_300ms_var(--ease-out)_300ms_both] flex-col items-center gap-4">
        <Logo className="h-14 w-16 text-fg motion-safe:animate-pulse" />
        <span className="sr-only">Loading</span>
      </div>
    </div>
  )
}
