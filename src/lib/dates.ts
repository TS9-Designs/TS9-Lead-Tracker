/** How dates read on screen. Dates from the database are YYYY-MM-DD; noon keeps them on the same day in any time zone. */

/** "Dec 13" */
export const shortDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** "Friday, December 11" */
export const longDate = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })

/** "Dec 11, 9:42 PM": when a lead came in. */
export const capturedLabel = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''

/** "Dec 13", or "Dec 13, 2025" when it isn't this year. */
export const dayLabel = (d: string, now = new Date()) =>
  new Date(`${d}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(d.slice(0, 4) === String(now.getFullYear()) ? {} : { year: 'numeric' }),
  })
