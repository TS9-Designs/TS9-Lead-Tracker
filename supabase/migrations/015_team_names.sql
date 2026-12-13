-- Names: how each person shows in the tracker ("Martin" rather than martinwangata), set on the Profile page.
-- Run once in the Supabase SQL editor. Safe to run again.
alter table public.team_members add column if not exists name text;
alter table public.team_members drop constraint if exists team_members_name_length;
alter table public.team_members add constraint team_members_name_length check (name is null or length(trim(name)) between 1 and 40);

-- The team can see each other's names. Anyone not approved still sees nothing but their own row.
drop policy if exists "team can see the team" on public.team_members;
create policy "team can see the team" on public.team_members for select to authenticated using (public.is_team_member());

-- Each person can change their own name, and nothing else: not their email, not anyone else's row.
revoke update on public.team_members from authenticated;
grant update (name) on public.team_members to authenticated;
drop policy if exists "change own name" on public.team_members;
create policy "change own name" on public.team_members for update to authenticated
  using (email = lower(auth.jwt() ->> 'email'))
  with check (email = lower(auth.jwt() ->> 'email'));
