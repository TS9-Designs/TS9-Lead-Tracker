-- How a website lead reached the site, as the visitor's browser noted it: the referring site's host, the page
-- they landed on, any utm_ campaign tags and the name of an ad or email click id, for their first arrival and their
-- latest arrival through a link ({"first": {...}, "last": {...}}). Written by the website's lead form (lead-intake),
-- empty for every other lead. The app sorts it into a channel (Google, Email, ...) when it shows it.
-- Run once in the Supabase SQL editor, before deploying the app that writes it. Safe to run again.
alter table public.leads add column if not exists came_from jsonb;
