-- History: who changed what on a lead, and when, so a change can be undone and a deleted lead brought back.
-- Run once in the Supabase SQL editor. The database writes it by itself; nobody can edit or remove it.
create table if not exists public.lead_history (
  id uuid primary key default gen_random_uuid(),
  -- No link to leads: the entry stays when its lead is deleted, so the lead can be restored.
  lead_id uuid not null,
  action text not null check (action in ('created', 'changed', 'deleted', 'restored')),
  -- changed: {"stage": {"from": "Contacted", "to": "Proposal sent"}}. deleted: {"lead": {...}, "updates": [...]}
  changes jsonb not null default '{}',
  changed_by text,
  changed_at timestamptz not null default now()
);

create index if not exists lead_history_lead_id_idx on public.lead_history (lead_id, changed_at desc);
create index if not exists lead_history_deleted_idx on public.lead_history (changed_at desc) where action = 'deleted';

alter table public.lead_history enable row level security;
drop policy if exists "team can read history" on public.lead_history;
create policy "team can read history" on public.lead_history for select to authenticated using (public.is_team_member());

create or replace function public.record_lead_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  -- Order on the board and the "last updated" stamp are not changes anyone would undo.
  skip constant text[] := array['position', 'updated_at', 'updated_by', 'captured_at', 'external_id'];
  who text := auth.jwt() ->> 'email';
  before jsonb;
  after jsonb;
  diff jsonb := '{}';
  k text;
begin
  if tg_op <> 'DELETE' then
    -- Server jobs (Cal.com, the lead form) sign in without an email but say who they are here.
    who := coalesce(who, new.updated_by);
  end if;

  if tg_op = 'INSERT' then
    insert into lead_history (lead_id, action, changed_by)
    values (new.id, case when exists (select 1 from lead_history where lead_id = new.id and action = 'deleted') then 'restored' else 'created' end, who);
    return new;
  elsif tg_op = 'DELETE' then
    -- Runs before the delete, while the lead's progress notes are still there to keep.
    insert into lead_history (lead_id, action, changes, changed_by)
    values (old.id, 'deleted', jsonb_build_object(
      'lead', to_jsonb(old),
      'updates', coalesce((select jsonb_agg(to_jsonb(u)) from lead_updates u where u.lead_id = old.id), '[]')
    ), who);
    return old;
  end if;

  before := to_jsonb(old) - skip;
  after := to_jsonb(new) - skip;
  for k in select jsonb_object_keys(after) loop
    if before -> k is distinct from after -> k then
      diff := diff || jsonb_build_object(k, jsonb_build_object('from', before -> k, 'to', after -> k));
    end if;
  end loop;
  if diff <> '{}' then
    insert into lead_history (lead_id, action, changes, changed_by) values (new.id, 'changed', diff, who);
  end if;
  return new;
end;
$$;

drop trigger if exists lead_history_write on public.leads;
create trigger lead_history_write after insert or update on public.leads
  for each row execute function public.record_lead_history();
drop trigger if exists lead_history_delete on public.leads;
create trigger lead_history_delete before delete on public.leads
  for each row execute function public.record_lead_history();

-- Live updates, skipped when an earlier run already turned them on.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'lead_history') then
    alter publication supabase_realtime add table public.lead_history;
  end if;
end $$;
