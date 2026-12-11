import { useEffect, useState } from 'react'

/** "Updated 3 min ago", counting up on its own. */
export function UpdatedAgo({ at }: { at: number | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])
  if (!at) return null
  const minutes = Math.max(0, Math.floor((now - at) / 60_000))
  return <span className="text-caption text-muted">{minutes === 0 ? 'Updated just now' : `Updated ${minutes} min ago`}</span>
}
