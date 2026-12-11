import { firstName } from '../lib/requests'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

interface Props {
  email: string
  photo?: string
  onProfile: () => void
  onSignOut: () => void
}

/** Who is signed in, at the top right of every page. Opens the profile. On a phone only the photo shows; sign out is in Settings. */
export function AccountMenu({ email, photo, onProfile, onSignOut }: Props) {
  return (
    <div className="flex items-center justify-end gap-1">
      <button aria-label="Your profile" className="flex min-w-0 cursor-pointer items-center gap-2 rounded-full p-1 text-left hover:bg-soft md:pr-3" title={email} onClick={onProfile}>
        <Avatar email={email} url={photo} className="size-8 text-caption" />
        <span className="hidden md:inline max-w-[160px] truncate text-small font-medium">{firstName(email)}</span>
      </button>
      <button aria-label="Sign out" title="Sign out" className="hidden md:block cursor-pointer rounded-control p-1.5 text-muted hover:bg-soft hover:text-fg" onClick={onSignOut}>
        <Icon name="signOut" />
      </button>
    </div>
  )
}
