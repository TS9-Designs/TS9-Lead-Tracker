-- Lets people fix a progress update they wrote. Only its text can change, only by its author, and the
-- tracker shows it was edited. Run once in the Supabase SQL editor. Safe to run again.
alter table public.lead_updates add column if not exists edited_at timestamptz;

revoke update on public.lead_updates from authenticated;
grant update (body, edited_at) on public.lead_updates to authenticated;

drop policy if exists "people can edit their own updates" on public.lead_updates;
create policy "people can edit their own updates" on public.lead_updates for update to authenticated
  using (public.is_team_member() and lower(author) = lower(auth.jwt()->>'email'))
  with check (public.is_team_member() and lower(author) = lower(auth.jwt()->>'email'));
