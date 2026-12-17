-- The team's Mailchimp SMS plan, so the dashboard can estimate the credits left. Mailchimp's API doesn't give the balance.
-- One row for the whole team; anyone on it can set it. Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.sms_plan (
  id smallint primary key default 1 check (id = 1),
  credits integer not null check (credits >= 0),
  renew_day smallint not null check (renew_day between 1 and 31),
  updated_at timestamptz not null default now()
);
alter table public.sms_plan enable row level security;

drop policy if exists "team can read" on public.sms_plan;
drop policy if exists "team can add" on public.sms_plan;
drop policy if exists "team can change" on public.sms_plan;
create policy "team can read" on public.sms_plan for select to authenticated using (public.is_team_member());
create policy "team can add" on public.sms_plan for insert to authenticated with check (public.is_team_member());
create policy "team can change" on public.sms_plan for update to authenticated
  using (public.is_team_member()) with check (public.is_team_member());
