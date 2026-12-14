-- When each person last opened their notifications, so the bell's count is the same on their phone and computer.
-- Each person can see and set only their own. Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.notification_reads (
  email text primary key default lower(auth.jwt() ->> 'email'),
  seen_at timestamptz not null default now()
);
alter table public.notification_reads enable row level security;

drop policy if exists "people see their own" on public.notification_reads;
drop policy if exists "people add their own" on public.notification_reads;
drop policy if exists "people change their own" on public.notification_reads;
create policy "people see their own" on public.notification_reads for select to authenticated
  using (public.is_team_member() and email = lower(auth.jwt() ->> 'email'));
create policy "people add their own" on public.notification_reads for insert to authenticated
  with check (public.is_team_member() and email = lower(auth.jwt() ->> 'email'));
create policy "people change their own" on public.notification_reads for update to authenticated
  using (public.is_team_member() and email = lower(auth.jwt() ->> 'email'))
  with check (email = lower(auth.jwt() ->> 'email'));
