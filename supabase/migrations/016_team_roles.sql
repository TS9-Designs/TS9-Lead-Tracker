-- Roles: who the tracker treats as the owner (makes the calls, adds payments, pays the bonus) and who as
-- marketing (brings the leads in, looks after unassigned leads, earns the bonus). Anyone else has neither.
-- Run once in the Supabase SQL editor. Safe to run again.
alter table public.team_members add column if not exists role text;
alter table public.team_members drop constraint if exists team_members_role_check;
alter table public.team_members add constraint team_members_role_check check (role is null or role in ('owner', 'marketing'));

-- The two people the tracker has always known. Change these if either signs in with another address.
update public.team_members set role = 'owner' where email = 'ts9designs@gmail.com' and role is null;
update public.team_members set role = 'marketing' where email = 'martinwangata@gmail.com' and role is null;

-- Roles are set here, not in the app: people can still change only their own name (015_team_names.sql).
-- To give someone a role:  update public.team_members set role = 'owner' where email = 'name@example.com';
