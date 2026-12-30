import { useContext } from 'react'
import type { Payout } from '../lib/bonus'
import { useRequests } from '../lib/requestsContext'
import { MembersContext, useNameOf, useRoleOf } from '../lib/team'

/**
 * Whose bonus it is, and what the person signed in may do with its payouts. The owner records a payout when they
 * make one and the person earning the bonus when they get one. Each can remove their own; the owner, any.
 */
export function useBonusRights() {
  const { me } = useRequests()
  const roleOf = useRoleOf()
  const role = roleOf(me)
  const nameOf = useNameOf()
  const members = useContext(MembersContext)
  const earner = members.find((m) => m.role === 'marketing')?.email
  const mine = (email: string) => !!me && email.toLowerCase() === me.toLowerCase()
  return {
    title: role === 'marketing' ? 'Your bonus' : earner ? `${nameOf(earner)}'s bonus` : 'Bonus',
    canRecord: role === 'owner' || role === 'marketing',
    canRemove: (p: Payout) => role === 'owner' || mine(p.paidBy),
    // Shown only for payouts the owner didn't record, so nobody records the same one twice.
    recordedBy: (p: Payout) => (roleOf(p.paidBy) === 'owner' ? '' : mine(p.paidBy) ? 'you' : nameOf(p.paidBy)),
  }
}
