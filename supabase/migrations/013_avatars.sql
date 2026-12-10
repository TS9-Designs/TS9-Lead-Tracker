-- Profile pictures. A private bucket holding one small image per person, named by their email.
-- Team members (signed in with two steps) can see everyone's; each person can only change their own.
-- Run in the Supabase SQL editor. Safe to run again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "team sees avatars" on storage.objects;
create policy "team sees avatars" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and public.is_team_member());

drop policy if exists "add own avatar" on storage.objects;
create policy "add own avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.is_team_member() and name = lower(auth.jwt() ->> 'email'));

drop policy if exists "change own avatar" on storage.objects;
create policy "change own avatar" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and public.is_team_member() and name = lower(auth.jwt() ->> 'email'))
  with check (bucket_id = 'avatars' and public.is_team_member() and name = lower(auth.jwt() ->> 'email'));

drop policy if exists "remove own avatar" on storage.objects;
create policy "remove own avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and public.is_team_member() and name = lower(auth.jwt() ->> 'email'));
