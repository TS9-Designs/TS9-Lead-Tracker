-- Shows when each person was last in the tracker. Run once in the Supabase SQL editor.
create table if not exists public.presence (
  email text primary key,
  last_seen timestamptz not null default now()
);

alter table public.presence enable row level security;

drop policy if exists "signed-in users read presence" on public.presence;
create policy "signed-in users read presence" on public.presence
  for select to authenticated using (true);

drop policy if exists "users add their own presence" on public.presence;
create policy "users add their own presence" on public.presence
  for insert to authenticated with check (email = (auth.jwt() ->> 'email'));

drop policy if exists "users update their own presence" on public.presence;
create policy "users update their own presence" on public.presence
  for update to authenticated
  using (email = (auth.jwt() ->> 'email'))
  with check (email = (auth.jwt() ->> 'email'));
