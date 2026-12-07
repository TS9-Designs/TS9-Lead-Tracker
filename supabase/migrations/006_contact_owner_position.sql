-- Contact details, who owns a lead, and card order on the board.
alter table public.leads add column if not exists email text not null default '';
alter table public.leads add column if not exists phone text not null default '';
alter table public.leads add column if not exists owner text;
alter table public.leads add column if not exists position double precision;
