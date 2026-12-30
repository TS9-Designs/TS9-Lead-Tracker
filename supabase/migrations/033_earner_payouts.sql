-- Lets the person earning the bonus record a payout they were paid, as well as the owner who paid it, and remove
-- the ones they recorded. The owner can still remove any. paid_by holds whoever recorded the payout.
-- Run once in the Supabase SQL editor. Safe to run again.
comment on column public.bonus_payouts.paid_by is 'Who recorded the payout: the owner who paid it, or the person earning the bonus who was paid.';

create or replace function public.can_record_payouts() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_team_member()
     and exists (select 1 from public.team_members where email = lower(auth.jwt() ->> 'email') and role in ('owner', 'marketing'));
$$;
revoke all on function public.can_record_payouts() from public;
grant execute on function public.can_record_payouts() to authenticated;

drop policy if exists "owner can record payouts" on public.bonus_payouts;
drop policy if exists "owner can remove payouts" on public.bonus_payouts;
drop policy if exists "owner or earner can record payouts" on public.bonus_payouts;
drop policy if exists "owner or recorder can remove payouts" on public.bonus_payouts;
create policy "owner or earner can record payouts" on public.bonus_payouts for insert to authenticated
  with check (public.can_record_payouts() and paid_by = lower(auth.jwt() ->> 'email'));
create policy "owner or recorder can remove payouts" on public.bonus_payouts for delete to authenticated
  using (public.is_owner() or (public.can_record_payouts() and paid_by = lower(auth.jwt() ->> 'email')));
