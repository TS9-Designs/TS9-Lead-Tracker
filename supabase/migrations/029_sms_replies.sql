-- Text replies from Mailchimp's SMS inbox, one row per reply, with the lead it belongs to when we can tell.
-- The server adds rows (Mailchimp's alert email is forwarded to /api/sms-reply); the team reads them and marks them handled.
-- Run once in the Supabase SQL editor. Safe to run again.
create table if not exists public.sms_replies (
  id uuid primary key default gen_random_uuid(),
  received_at timestamptz not null default now(),
  contact_name text not null default '',
  body text not null,
  -- Mailchimp's id for the conversation, from the "View Message" link. Once a reply is tied to a lead, later replies on it follow.
  thread_id text,
  lead_id uuid references public.leads (id) on delete set null,
  -- How the lead was found: thread (same conversation as before), name (one lead has that name), ambiguous (several do), none.
  match text not null default 'none' check (match in ('thread', 'name', 'ambiguous', 'none')),
  candidate_ids uuid[] not null default '{}',
  is_stop boolean not null default false,
  dedupe_key text not null unique,
  handled_at timestamptz,
  handled_by text
);

create index if not exists sms_replies_open_idx on public.sms_replies (received_at desc) where handled_at is null;
create index if not exists sms_replies_thread_idx on public.sms_replies (thread_id) where thread_id is not null;
create index if not exists sms_replies_lead_idx on public.sms_replies (lead_id);

alter table public.sms_replies enable row level security;

create policy "team can read replies" on public.sms_replies for select to authenticated using (public.is_team_member());
create policy "team can update replies" on public.sms_replies for update to authenticated using (public.is_team_member()) with check (public.is_team_member());

alter publication supabase_realtime add table public.sms_replies;
