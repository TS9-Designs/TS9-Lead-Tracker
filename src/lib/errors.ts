/** Raw error messages from the browser, Supabase and the server, and what to tell people instead. */
const PLAIN: [RegExp, string][] = [
  [/failed to fetch|load failed|networkerror|network request failed|fetch failed|err_internet|offline/i, 'The tracker couldn’t reach the internet. Check your connection and try again.'],
  [/timed? ?out|timeout|aborted/i, 'The server took too long to answer. Try again in a moment.'],
  [/jwt|token (?:has )?expired|refresh token|not authenticated|auth session missing/i, 'Your sign-in has run out. Reload the page and sign in again.'],
  [/row-level security|permission denied|42501|insufficient privilege/i, 'You don’t have permission to do that.'],
  [/duplicate key|already exists|23505/i, 'That is already saved.'],
  [/payload too large|too large|maximum allowed size|413/i, 'That file is too big. Try a smaller one.'],
  [/\b50[0234]\b|service unavailable|bad gateway|internal server error/i, 'The server is having trouble. Try again in a few minutes.'],
]

/** A plain sentence for what went wrong, or the server's own words if it is something new. */
export function reason(message: string | null | undefined): string {
  const m = (message ?? '').replace(/^\w*Error:\s*/, '').trim()
  if (!m) return 'Something went wrong. Try again.'
  for (const [test, plain] of PLAIN) if (test.test(m)) return plain
  return `The server said: ${/[.!?]$/.test(m) ? m : `${m}.`}`
}

/** "Could not save. The tracker couldn’t reach the internet…" */
export const couldNot = (what: string, message: string | null | undefined) => `Could not ${what}. ${reason(message)}`
