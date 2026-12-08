-- Two-step sign-in: leads, updates and presence are only visible once the person has entered a code
-- from their authenticator app (the "aal2" level in their sign-in token). A person with no authenticator
-- yet is sent to a setup screen by the app and sees no leads until they finish it.
-- Run in the Supabase SQL editor AFTER the app with the setup screens is deployed.
create or replace function public.is_team_member() returns boolean
language sql stable security definer set search_path = public as $$
  select (auth.jwt() ->> 'aal') = 'aal2'
     and exists (select 1 from public.team_members where email = lower(auth.jwt() ->> 'email'));
$$;

-- If someone loses their phone: in Supabase, Authentication > Users > the person > remove their authenticator
-- factor. They then set up a new one at their next sign-in.
