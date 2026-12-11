/** A person's picture, or their initial until they add one. Pass the size as a class. */
export function Avatar({ email, url, className = 'size-7 text-caption' }: { email: string; url?: string; className?: string }) {
  return url ? (
    <img src={url} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />
  ) : (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-accent font-semibold text-bg ${className}`}>
      {email.charAt(0).toUpperCase()}
    </span>
  )
}
