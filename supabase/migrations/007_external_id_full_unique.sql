-- lead-intake upserts with ?on_conflict=external_id, which Postgres can only
-- match against a plain unique index. The partial index from 003 made every
-- intake call fail with 42P10. Rows without an external_id are still allowed
-- many times, because NULLs never collide in a unique index.
drop index if exists public.leads_external_id_key;
create unique index leads_external_id_key on public.leads (external_id);
