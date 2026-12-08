-- Marks a request once its email has gone out, so it is never emailed twice.
alter table public.lead_requests add column if not exists notified_at timestamptz;
