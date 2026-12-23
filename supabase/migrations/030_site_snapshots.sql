-- Website traffic snapshots, imported from Microsoft Clarity's dashboard export (CSV).
-- One row per date range; importing the same range again replaces it. Only team members can read or add them.
-- Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.site_snapshots (
  id uuid primary key default gen_random_uuid(),
  range_start date not null,
  range_end date not null,
  data jsonb not null,
  imported_by text,
  imported_at timestamptz not null default now(),
  unique (range_start, range_end)
);

alter table public.site_snapshots enable row level security;

create policy "team can read snapshots" on public.site_snapshots for select to authenticated using (public.is_team_member());
create policy "team can add snapshots" on public.site_snapshots for insert to authenticated with check (public.is_team_member());
create policy "team can replace snapshots" on public.site_snapshots for update to authenticated using (public.is_team_member()) with check (public.is_team_member());
create policy "team can remove snapshots" on public.site_snapshots for delete to authenticated using (public.is_team_member());
