import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'
/** What was picked on this device: a theme, or whatever the phone or computer is set to. */
export type ThemeChoice = Theme | 'system'
const KEY = 'ts9-theme'
const DARK = '(prefers-color-scheme: dark)'

const initial = (): ThemeChoice => {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
  } catch { /* storage blocked: stay light */ }
  return 'light'
}

const systemTheme = (): Theme => (window.matchMedia?.(DARK).matches ? 'dark' : 'light')

/** Light by default, like the website; dark, or following the device's own setting, if picked on this device. */
export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(initial)
  const [system, setSystem] = useState<Theme>(systemTheme)
  const theme: Theme = choice === 'system' ? system : choice

  useEffect(() => {
    const media = window.matchMedia?.(DARK)
    if (!media) return
    const follow = () => setSystem(media.matches ? 'dark' : 'light')
    media.addEventListener('change', follow)
    return () => media.removeEventListener('change', follow)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const choose = useCallback((next: ThemeChoice) => {
    try { localStorage.setItem(KEY, next) } catch { /* ignore */ }
    setChoice(next)
  }, [])

  return { theme, choice, choose }
}
