import { describe, expect, it } from 'vitest'
import { couldNot, reason } from '../../src/lib/errors'
import { friendlyAuthError } from '../../src/lib/password'

describe('plain error messages', () => {
  it('says what went wrong in plain words, not the raw error', () => {
    const offline = 'The tracker couldn’t reach the internet. Check your connection and try again.'
    expect(reason('TypeError: Failed to fetch')).toBe(offline)
    expect(reason('Load failed')).toBe(offline)
    expect(reason('NetworkError when attempting to fetch resource.')).toBe(offline)
    expect(reason('JWT expired')).toBe('Your sign-in has run out. Reload the page and sign in again.')
    expect(reason('new row violates row-level security policy for table "leads"')).toBe('You don’t have permission to do that.')
    expect(reason('The object exceeded the maximum allowed size')).toBe('That file is too big. Try a smaller one.')
  })

  it('passes on anything new in the server’s own words, and never says nothing', () => {
    expect(reason('value too long for type character varying(120)')).toBe('The server said: value too long for type character varying(120).')
    expect(reason('')).toBe('Something went wrong. Try again.')
    expect(reason(undefined)).toBe('Something went wrong. Try again.')
  })

  it('reads as one sentence about what could not be done', () => {
    expect(couldNot('save', 'TypeError: Failed to fetch')).toBe('Could not save. The tracker couldn’t reach the internet. Check your connection and try again.')
  })

  it('applies to sign-in too', () => {
    expect(friendlyAuthError('TypeError: Failed to fetch')).toBe('The tracker couldn’t reach the internet. Check your connection and try again.')
    expect(friendlyAuthError('Invalid login credentials')).toContain('Wrong email or password')
  })
})
