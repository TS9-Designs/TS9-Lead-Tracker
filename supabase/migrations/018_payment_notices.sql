-- How much of each lead's payments the team has already been emailed about, so each payment is announced once.
-- Only the server reads and writes it. Kept after a lead is deleted, so bringing the lead back does not
-- announce its old payments again. Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.payment_notices (
  lead_id uuid primary key,
  total numeric not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.payment_notices enable row level security;

-- Payments logged before this existed count as announced.
insert into public.payment_notices (lead_id, total)
select l.id, coalesce((select sum(coalesce((p->>'amount')::numeric, 0)) from jsonb_array_elements(coalesce(l.payments, '[]'::jsonb)) p), 0)
from public.leads l
on conflict (lead_id) do nothing;
