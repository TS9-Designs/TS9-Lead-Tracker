-- When each lead was captured. Older rows stay null unless filled in by hand.
alter table public.leads add column if not exists captured_at timestamptz;
alter table public.leads alter column captured_at set default now();
