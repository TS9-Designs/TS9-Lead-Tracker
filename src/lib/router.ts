import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { parse } from './routes'

export { parse, pathFor, type Page, type Route } from './routes'

const listeners = new Set<() => void>()

function subscribe(changed: () => void) {
  listeners.add(changed)
  return () => listeners.delete(changed)
}

const snapshot = () => window.location.pathname + window.location.search

/** The current path and query. Re-renders on navigate() and on the browser's back and forward. */
export function useLocation() {
  const href = useSyncExternalStore(subscribe, snapshot)
  const url = new URL(href, window.location.origin)
  return { pathname: url.pathname, params: url.searchParams, route: parse(url.pathname) }
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Re-render for the new address, animated with the browser's view transitions where it has them.
 * A new page fades in; a lead opening or closing over the same page animates only its window (see index.css).
 */
function show(fromPath: string, toPath: string, change: () => void, animate = true) {
  const apply = () => {
    change()
    flushSync(() => listeners.forEach((changed) => changed()))
  }
  if (!animate || !document.startViewTransition || reducedMotion()) return apply()

  const root = document.documentElement
  root.dataset.transition = fromPath === toPath ? 'lead' : 'page'
  const transition = document.startViewTransition(apply)
  void transition.finished.finally(() => delete root.dataset.transition)
}

interface NavigateOptions {
  /** Swap the current history entry instead of adding one. */
  replace?: boolean
  /** Stay where you are on the page, for things that open over it. */
  keepScroll?: boolean
  state?: unknown
}

export function navigate(to: string, { replace = false, keepScroll = false, state = null }: NavigateOptions = {}) {
  if (to === snapshot()) return
  const from = window.location.pathname
  const toPath = new URL(to, window.location.origin).pathname
  show(from, toPath, () => {
    window.history[replace ? 'replaceState' : 'pushState'](state, '', to)
    current = toPath
    if (!keepScroll) window.scrollTo(0, 0)
  })
}

// Back and forward. The address has already changed when this runs, so remember the one before.
let current = typeof window === 'undefined' ? '/' : window.location.pathname
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    const from = current
    current = window.location.pathname
    // Safari's swipe back animates by itself; animating again on top would look doubled.
    show(from, current, () => {}, !(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition)
  })
}
