import { Avatar } from './Avatar'
import { Icon } from './Icon'

interface Props {
  email: string
  photo?: string
  onProfile: () => void
  onSignOut: () => void
}

/** Who is signed in, at the top right of every page. The name opens the profile. */
export function AccountMenu({ email, photo, onProfile, onSignOut }: Props) {
  return (
    <div className="flex items-center justify-end gap-1">
      <button className="flex min-w-0 cursor-pointer items-center gap-2 rounded-full py-1 pl-1 pr-3 text-left hover:bg-soft" title={email} onClick={onProfile}>
        <Avatar email={email} url={photo} className="size-8 text-xs" />
        <span className="max-w-[160px] truncate text-[13px] font-medium">{email.split('@')[0]}</span>
      </button>
      <button aria-label="Sign out" title="Sign out" className="cursor-pointer rounded-lg p-1.5 text-muted hover:bg-soft hover:text-fg" onClick={onSignOut}>
        <Icon name="signOut" />
      </button>
    </div>
  )
}
