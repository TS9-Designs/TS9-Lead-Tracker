-- When the person who asked was told their request was done, so it is announced once, even if it is
-- reopened and marked done again. Only the server sets it. Run once in the Supabase SQL editor. Safe to run again.
alter table public.lead_requests add column if not exists done_notified_at timestamptz;
