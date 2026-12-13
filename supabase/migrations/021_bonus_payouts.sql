-- Bonus the owner has paid out to marketing, so both can see what was earned, paid and is still to pay.
-- Everyone on the team can see payouts; only the owner can record or remove one.
-- Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.bonus_payouts (
  id uuid primary key default gen_random_uuid(),
  amount numeric not null check (amount > 0),
  paid_on date not null default current_date,
  note text not null default '' check (length(note) <= 200),
  paid_by text not null default lower(auth.jwt() ->> 'email'),
  created_at timestamptz not null default now()
);
create index if not exists bonus_payouts_paid_on_idx on public.bonus_payouts (paid_on desc);
alter table public.bonus_payouts enable row level security;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_team_member()
     and exists (select 1 from public.team_members where email = lower(auth.jwt() ->> 'email') and role = 'owner');
$$;

drop policy if exists "team can see payouts" on public.bonus_payouts;
drop policy if exists "owner can record payouts" on public.bonus_payouts;
drop policy if exists "owner can remove payouts" on public.bonus_payouts;
create policy "team can see payouts" on public.bonus_payouts for select to authenticated using (public.is_team_member());
create policy "owner can record payouts" on public.bonus_payouts for insert to authenticated
  with check (public.is_owner() and paid_by = lower(auth.jwt() ->> 'email'));
create policy "owner can remove payouts" on public.bonus_payouts for delete to authenticated using (public.is_owner());

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'bonus_payouts') then
    alter publication supabase_realtime add table public.bonus_payouts;
  end if;
end $$;
