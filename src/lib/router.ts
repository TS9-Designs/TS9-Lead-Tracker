import { useSyncExternalStore } from 'react'
import { parse } from './routes'

export { parse, pathFor, type Page, type Route } from './routes'

const listeners = new Set<() => void>()

function subscribe(changed: () => void) {
  listeners.add(changed)
  window.addEventListener('popstate', changed)
  return () => {
    listeners.delete(changed)
    window.removeEventListener('popstate', changed)
  }
}

const snapshot = () => window.location.pathname + window.location.search

/** The current path and query. Re-renders on navigate() and on the browser's back and forward. */
export function useLocation() {
  const href = useSyncExternalStore(subscribe, snapshot)
  const url = new URL(href, window.location.origin)
  return { pathname: url.pathname, params: url.searchParams, route: parse(url.pathname) }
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
  window.history[replace ? 'replaceState' : 'pushState'](state, '', to)
  if (!keepScroll) window.scrollTo(0, 0)
  listeners.forEach((changed) => changed())
}
