import { useSyncExternalStore } from 'react'
import { todayStr } from '../lib/leads'

/** Tell React to look at the date again just after midnight, and when the tab comes back (timers stop while a laptop sleeps). */
function subscribe(onChange: () => void) {
  let timer = 0
  const schedule = () => {
    window.clearTimeout(timer)
    const now = new Date()
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    timer = window.setTimeout(() => {
      onChange()
      schedule()
    }, midnight.getTime() - now.getTime() + 1000)
  }
  const wake = () => {
    if (document.visibilityState !== 'visible') return
    onChange()
    schedule()
  }
  schedule()
  document.addEventListener('visibilitychange', wake)
  return () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', wake)
  }
}

/**
 * Today's date (YYYY-MM-DD), which changes at midnight. Reading the date while drawing would leave a page
 * left open overnight showing yesterday, and last month's numbers as "this month".
 */
export const useToday = () => useSyncExternalStore(subscribe, todayStr)
