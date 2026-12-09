-- Adds the "City approval" stage: paid clients whose plans are with the city.
-- Run once in the Supabase SQL editor before using the new column.
alter table public.leads drop constraint if exists leads_stage_check;
alter table public.leads
  add constraint leads_stage_check
  check (stage in ('New lead','Contacted','Call booked','Proposal sent','Paid / started','City approval','Lost'));
