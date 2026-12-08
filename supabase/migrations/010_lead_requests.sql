-- Requests between team members, each tied to a lead ("How much did Razvan pay?").
-- Run once in the Supabase SQL editor. Visible only to approved team members who passed two-step sign-in.
create table if not exists public.lead_requests (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  from_email text not null,
  to_email text not null,
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by text
);

create index if not exists lead_requests_lead_id_idx on public.lead_requests (lead_id, created_at desc);
create index if not exists lead_requests_open_idx on public.lead_requests (to_email) where done_at is null;

alter table public.lead_requests enable row level security;

create policy "team can read requests" on public.lead_requests for select to authenticated using (public.is_team_member());
create policy "team can add requests" on public.lead_requests for insert to authenticated with check (public.is_team_member());
create policy "team can update requests" on public.lead_requests for update to authenticated using (public.is_team_member()) with check (public.is_team_member());
create policy "team can remove requests" on public.lead_requests for delete to authenticated using (public.is_team_member());

alter publication supabase_realtime add table public.lead_requests;
