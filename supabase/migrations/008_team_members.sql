-- Approved emails. Anyone can create an account, but only emails on this list can see or change leads.
-- Run once in the Supabase SQL editor, before turning on "Allow new users to sign up".
create table if not exists public.team_members (
  email text primary key,
  added_at timestamptz not null default now(),
  constraint team_members_lowercase check (email = lower(email))
);

alter table public.team_members enable row level security;

-- A signed-in person can only see their own row (the app uses this to tell approved from waiting).
drop policy if exists "see own team row" on public.team_members;
create policy "see own team row" on public.team_members
  for select to authenticated using (email = lower(auth.jwt() ->> 'email'));

-- Everyone who already has an account stays approved.
insert into public.team_members (email)
select lower(email) from auth.users where email is not null
on conflict do nothing;

-- True when the signed-in person's email is on the list.
create or replace function public.is_team_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where email = lower(auth.jwt() ->> 'email'));
$$;
revoke all on function public.is_team_member() from public;
grant execute on function public.is_team_member() to authenticated;

-- leads
drop policy if exists "team can read" on public.leads;
drop policy if exists "team can insert" on public.leads;
drop policy if exists "team can update" on public.leads;
drop policy if exists "team can delete" on public.leads;
create policy "team can read" on public.leads for select to authenticated using (public.is_team_member());
create policy "team can insert" on public.leads for insert to authenticated with check (public.is_team_member());
create policy "team can update" on public.leads for update to authenticated using (public.is_team_member()) with check (public.is_team_member());
create policy "team can delete" on public.leads for delete to authenticated using (public.is_team_member());

-- progress updates
drop policy if exists "team can read updates" on public.lead_updates;
drop policy if exists "team can add updates" on public.lead_updates;
drop policy if exists "team can remove updates" on public.lead_updates;
create policy "team can read updates" on public.lead_updates for select to authenticated using (public.is_team_member());
create policy "team can add updates" on public.lead_updates for insert to authenticated with check (public.is_team_member());
create policy "team can remove updates" on public.lead_updates for delete to authenticated using (public.is_team_member());

-- who is online
drop policy if exists "signed-in users read presence" on public.presence;
drop policy if exists "users add their own presence" on public.presence;
drop policy if exists "users update their own presence" on public.presence;
create policy "signed-in users read presence" on public.presence
  for select to authenticated using (public.is_team_member());
create policy "users add their own presence" on public.presence
  for insert to authenticated with check (public.is_team_member() and email = (auth.jwt() ->> 'email'));
create policy "users update their own presence" on public.presence
  for update to authenticated
  using (public.is_team_member() and email = (auth.jwt() ->> 'email'))
  with check (public.is_team_member() and email = (auth.jwt() ->> 'email'));

-- To approve someone later:  insert into public.team_members (email) values ('name@example.com');
-- To remove someone:         delete from public.team_members where email = 'name@example.com';
