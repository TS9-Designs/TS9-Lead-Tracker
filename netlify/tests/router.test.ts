import { describe, expect, it } from 'vitest'
import { parse, pathFor } from '../../src/lib/routes'

describe('parse', () => {
  it('reads each page from its address', () => {
    expect(parse('/')).toEqual({ page: 'home' })
    expect(parse('/leads')).toEqual({ page: 'leads', month: null })
    expect(parse('/leads/2026-12')).toEqual({ page: 'leads', month: '2026-12' })
    expect(parse('/months')).toEqual({ page: 'months' })
    expect(parse('/bonus')).toEqual({ page: 'bonus' })
    expect(parse('/profile')).toEqual({ page: 'profile' })
    expect(parse('/settings')).toEqual({ page: 'settings' })
  })

  it('ignores a month that is not a month', () => {
    expect(parse('/leads/december')).toEqual({ page: 'leads', month: null })
  })

  it('sends unknown addresses to the dashboard', () => {
    expect(parse('/nowhere')).toEqual({ page: 'home' })
  })
})

describe('pathFor', () => {
  it('round-trips with parse', () => {
    for (const path of ['/', '/leads', '/leads/2026-12', '/months', '/bonus', '/profile', '/settings']) {
      const r = parse(path)
      expect(pathFor(r.page, r.page === 'leads' ? r.month ?? undefined : undefined)).toBe(path)
    }
  })
})
