-- Run once in the Supabase SQL editor.
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lead_date date not null,
  source text not null default 'Meta lead ad'
    check (source in ('Meta lead ad','Website','SMS reply','Referral','Repeat client','Other')),
  size_text text not null default '',
  band text not null default 'small' check (band in ('big','small')),
  type text not null default '',
  location text not null default '',
  stage text not null default 'New lead'
    check (stage in ('New lead','Contacted','Call booked','Proposal sent','Paid / started','City approval','Lost')),
  call_date date,
  rate numeric not null default 5 check (rate >= 0 and rate <= 100),
  payments jsonb not null default '[]'::jsonb,
  quote numeric check (quote is null or quote >= 0),
  note text not null default '',
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table public.leads enable row level security;

-- Only invited (signed-in) users can read or write. Turn off public sign-ups in
-- Authentication > Providers > Email ("Allow new users to sign up") and invite
-- the two team emails by hand.
create policy "team can read" on public.leads for select to authenticated using (true);
create policy "team can insert" on public.leads for insert to authenticated with check (true);
create policy "team can update" on public.leads for update to authenticated using (true) with check (true);
create policy "team can delete" on public.leads for delete to authenticated using (true);

alter publication supabase_realtime add table public.leads;
