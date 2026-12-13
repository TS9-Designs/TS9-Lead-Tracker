-- A deleted lead is kept with its requests too, so bringing it back restores them.
-- Run once in the Supabase SQL editor, after 014_lead_history.sql. Safe to run again.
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
    -- Runs before the delete, while the lead's progress notes and requests are still there to keep.
    insert into lead_history (lead_id, action, changes, changed_by)
    values (old.id, 'deleted', jsonb_build_object(
      'lead', to_jsonb(old),
      'updates', coalesce((select jsonb_agg(to_jsonb(u)) from lead_updates u where u.lead_id = old.id), '[]'),
      'requests', coalesce((select jsonb_agg(to_jsonb(r)) from lead_requests r where r.lead_id = old.id), '[]')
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
