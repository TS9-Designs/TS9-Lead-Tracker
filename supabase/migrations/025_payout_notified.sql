-- When the bonus earner was told about a payout, so each one is announced once.
-- Only the server sets it. Run once in the Supabase SQL editor. Safe to run again.
alter table public.bonus_payouts add column if not exists notified_at timestamptz;
