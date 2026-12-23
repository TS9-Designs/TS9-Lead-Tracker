-- Competitors: what five rivals publish about price, speed and coverage, next to TS9's own row.
-- The team edits the facts on the Competitors page; every edit is kept in competitor_changes so the
-- page can show the old value for a week. Once a week a scheduled function reads each rival's watched
-- pages and notes when one changed (page_status, page_note), so someone knows to check the facts.
-- Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.competitors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text not null unique,
  position int not null default 0,
  ours boolean not null default false,
  mep text not null default '',
  full_set text not null default '',
  turnaround text not null default '',
  coverage text not null default '',
  quote text not null default '',
  -- Public pages the weekly check reads. Set here, not on the page.
  pages text[] not null default '{}',
  page_hashes jsonb not null default '{}',
  page_prices jsonb not null default '{}',
  page_status text check (page_status in ('same', 'changed', 'failed')),
  page_note text,
  page_changed_at timestamptz,
  checked_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.competitor_changes (
  id uuid primary key default gen_random_uuid(),
  competitor_id uuid not null references public.competitors (id) on delete cascade,
  field text not null check (field in ('mep', 'full_set', 'turnaround', 'coverage', 'quote')),
  old_value text not null,
  new_value text not null,
  changed_at timestamptz not null default now(),
  changed_by text
);

alter table public.competitors enable row level security;
alter table public.competitor_changes enable row level security;

drop policy if exists "team can read competitors" on public.competitors;
drop policy if exists "team can edit competitors" on public.competitors;
drop policy if exists "team can read competitor changes" on public.competitor_changes;
drop policy if exists "team can add competitor changes" on public.competitor_changes;
create policy "team can read competitors" on public.competitors for select to authenticated using (public.is_team_member());
create policy "team can edit competitors" on public.competitors for update to authenticated using (public.is_team_member()) with check (public.is_team_member());
create policy "team can read competitor changes" on public.competitor_changes for select to authenticated using (public.is_team_member());
create policy "team can add competitor changes" on public.competitor_changes for insert to authenticated with check (public.is_team_member());

-- The team edits facts only; the watched pages and the weekly check's results are the server's.
revoke update on public.competitors from authenticated;
grant update (mep, full_set, turnaround, coverage, quote, updated_at, updated_by) on public.competitors to authenticated;

-- What each site said on Dec 23, 2026.
insert into public.competitors (name, domain, position, ours, mep, full_set, turnaround, coverage, quote, pages) values
  ('TS9Designs', 'ts9designs.com', 0, true, '$2,100', '$4,900', '4 to 10 days', '17 states, stamped and sealed', 'Online estimator', '{}'),
  ('Residential PE', 'residentialpe.com', 1, false, '$599', 'Not published', '48 to 72 hours', '50 states, PE licensed where you build', 'Free quote, usually within the hour', '{https://residentialpe.com/mep-engineer-services/}'),
  ('PermitZIP', 'permitzip.com', 2, false, 'After quote form', 'After quote form', '2 weeks or engineering free', 'Licensed in several states (Virginia base)', 'Instant quote form, then a meeting', '{https://www.permitzip.com/}'),
  ('Make A Site Plan', 'makeasiteplan.com', 3, false, 'Custom quote', '$1,800', 'Not published', '50 states, stamp not included', 'Quote first, pay after scope', '{https://makeasiteplan.com/pricing}'),
  ('SitePlaners', 'siteplaners.com', 4, false, 'Unknown', 'Unknown', 'Unknown', '50 states, sealed (Google listing)', 'Site did not load', '{https://siteplaners.com/services}'),
  ('Fiverr gigs', 'fiverr.com', 5, false, '$100 to $500', 'Varies', 'Varies', 'Varies by seller', 'Buy a gig', '{}')
on conflict (domain) do nothing;
