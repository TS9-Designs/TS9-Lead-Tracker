import { reason } from './errors'

/** Same rule everywhere a password is chosen: sign-up, reset link, Change password. Returns a message, or null if fine. */
export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 10) return 'Use at least 10 characters.'
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password))
    return 'Include an upper case letter, a lower case letter and a number.'
  if (password !== confirm) return 'The two passwords do not match.'
  return null
}

/** Turns Supabase's auth errors into plain sentences. */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Wrong email or password. If you forgot it, use "Forgot your password?" below.'
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Check your inbox for the confirmation link we sent when you signed up.'
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many emails have been sent in the last hour. Wait a few minutes and try once more.'
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'There is no account for that email. Ask the team to add you.'
  if (m.includes('same password') || m.includes('different from the old')) return 'Choose a password you have not used on this account before.'
  if (m.includes('weak') || m.includes('pwned')) return 'That password is too easy to guess. Choose a longer or less common one.'
  return reason(message)
}
