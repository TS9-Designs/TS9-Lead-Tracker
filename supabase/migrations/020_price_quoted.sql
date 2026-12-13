-- The price agreed with the client, so the tracker can show what they still owe.
-- Run once in the Supabase SQL editor. Safe to run again.
alter table public.leads add column if not exists quote numeric check (quote is null or quote >= 0);
