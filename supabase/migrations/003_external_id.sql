-- Lets the lead intake skip a lead it has already added (Meta's lead id goes here).
-- Run once in the Supabase SQL editor.
alter table public.leads add column if not exists external_id text;
create unique index if not exists leads_external_id_key on public.leads (external_id) where external_id is not null;
