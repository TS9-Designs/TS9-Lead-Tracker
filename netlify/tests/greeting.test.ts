import { describe, expect, it } from 'vitest'
import { greeting } from '../../src/lib/greeting'

describe('greeting', () => {
  it('follows the time of day', () => {
    expect(greeting(4)).toBe('Good morning')
    expect(greeting(11)).toBe('Good morning')
    expect(greeting(12)).toBe('Good afternoon')
    expect(greeting(17)).toBe('Good afternoon')
    expect(greeting(18)).toBe('Good evening')
    expect(greeting(1)).toBe('Good evening')
  })
})
