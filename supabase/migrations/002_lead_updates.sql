-- Progress log: a dated note per lead, with who wrote it.
-- Run once in the Supabase SQL editor (after schema.sql).
create table if not exists public.lead_updates (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  body text not null check (length(trim(body)) > 0),
  author text,
  created_at timestamptz not null default now()
);

create index if not exists lead_updates_lead_id_idx on public.lead_updates (lead_id, created_at desc);

alter table public.lead_updates enable row level security;

create policy "team can read updates" on public.lead_updates for select to authenticated using (true);
create policy "team can add updates" on public.lead_updates for insert to authenticated with check (true);
create policy "team can remove updates" on public.lead_updates for delete to authenticated using (true);

alter publication supabase_realtime add table public.lead_updates;
