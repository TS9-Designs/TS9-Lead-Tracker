-- Proposal follow-up nudges already sent, so each quiet stretch gets at most one nudge at a week and one at two weeks.
-- Only the server reads and writes it. Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.proposal_nudges (
  lead_id uuid not null references public.leads (id) on delete cascade,
  quiet_since date not null,
  step smallint not null check (step in (1, 2)),
  sent_at timestamptz not null default now(),
  primary key (lead_id, quiet_since, step)
);
alter table public.proposal_nudges enable row level security;
