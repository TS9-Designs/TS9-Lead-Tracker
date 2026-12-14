-- Devices that turned on phone alerts. The server reads these to send requests, @ mentions and payments as alerts.
-- Each person sees, adds and removes only their own devices. Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  email text not null default lower(auth.jwt() ->> 'email'),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_email_idx on public.push_subscriptions (email);
alter table public.push_subscriptions enable row level security;

drop policy if exists "people see their own devices" on public.push_subscriptions;
drop policy if exists "people add their own devices" on public.push_subscriptions;
drop policy if exists "people change their own devices" on public.push_subscriptions;
drop policy if exists "people remove their own devices" on public.push_subscriptions;
create policy "people see their own devices" on public.push_subscriptions for select to authenticated
  using (public.is_team_member() and email = lower(auth.jwt() ->> 'email'));
create policy "people add their own devices" on public.push_subscriptions for insert to authenticated
  with check (public.is_team_member() and email = lower(auth.jwt() ->> 'email'));
create policy "people change their own devices" on public.push_subscriptions for update to authenticated
  using (public.is_team_member() and email = lower(auth.jwt() ->> 'email'))
  with check (email = lower(auth.jwt() ->> 'email'));
create policy "people remove their own devices" on public.push_subscriptions for delete to authenticated
  using (public.is_team_member() and email = lower(auth.jwt() ->> 'email'));
