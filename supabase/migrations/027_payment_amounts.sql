-- The payment amounts the team has already been told about for each lead, so a payment taken away and put
-- back, or lowered and raised again, is not announced twice. Only the server reads and writes it.
-- Run once in the Supabase SQL editor. Safe to run again.
alter table public.payment_notices add column if not exists announced numeric[] not null default '{}';

-- Payments logged before this existed count as announced.
update public.payment_notices n
set announced = coalesce((
  select array_agg(coalesce((p->>'amount')::numeric, 0))
  from public.leads l, jsonb_array_elements(coalesce(l.payments, '[]'::jsonb)) p
  where l.id = n.lead_id and coalesce((p->>'amount')::numeric, 0) > 0
), '{}')
where n.announced = '{}';
