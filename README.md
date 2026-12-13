# TS9 Lead Tracker

Shared month-to-month lead and bonus tracker. React, TypeScript, Tailwind CSS, Supabase (database and email sign-in). Text is set in Montserrat, loaded from Google Fonts in `index.html`; the font stack is `--font-sans` in `src/index.css`.

- Bonus is 5% of fees paid on new clients. Repeat-client rows default to 0%. The rate is editable per lead.
- Big projects are over 3,000 sq ft; a size range counts by its top end. Everything else is smaller.
- Each lead can hold a phone and email so the team can call or write without opening Mailchimp. Only signed-in team members can read them. Mailchimp stays the master list for emails and texts.

## Setup

1. Create a Supabase project. In the SQL editor, run `supabase/schema.sql`.
2. Run `supabase/migrations/008_team_members.sql`. Then Authentication > Providers > Email: turn on "Allow new users to sign up" and keep "Confirm email" on. Anyone can create an account, but only emails in `public.team_members` can see leads. Approve someone with `insert into public.team_members (email) values ('name@example.com');` (lowercase). To make them the owner (makes the calls, adds payments) or marketing (looks after unassigned leads, earns the bonus), run `update public.team_members set role = 'owner' where email = 'name@example.com';` (see `supabase/migrations/016_team_roles.sql`).
3. Authentication > URL Configuration: set the Site URL to the deployed address (and add `http://localhost:5173` as a redirect for local work).
4. Copy `.env.example` to `.env` and fill in the project URL and the anon public key.

```bash
npm install
npm run dev
npm test
```

After `schema.sql`, also run the files in `supabase/migrations/` in order (they add the per-lead progress log).

Automatic lead and booking sync is described in `docs/AUTOMATION.md`.

## Browser tests

`npm run test:e2e` opens the app in a real browser (computer and phone sizes) and checks moving between pages, Back and refresh, opening and closing a lead, the loading placeholders, and changing leads: adding, editing, progress updates, payments, deleting, a teammate's changes showing live, and the date and this month's numbers turning over at midnight. It runs against a pretend Supabase (`e2e/fake-supabase.ts`) with made-up leads, so it needs no account or authenticator code and never touches real data. The pretend Supabase keeps what the app saves and announces each change over its live connection, as the real one does, so tests can check what reached the database. It can run while `npm run dev` is open.

`e2e/accessibility.e2e.ts` also runs axe on every page and the lead window, in light and dark: missing labels, low colour contrast, broken ARIA and the like fail the tests, with each problem and the element it was found on.

The first time, install the browser: `npx playwright install chromium`.

GitHub runs all the checks on every pull request and after each merge to `main` (`.github/workflows/checks.yml`): lint, types, build, unit tests and browser tests. The pull request shows a mark for each. When the browser tests fail, the run keeps a recording of each failed test under its Artifacts, which `npx playwright show-trace` opens.

Every pull request also gets a Netlify deploy preview, linked in a comment on the pull request. A strip along the top of each preview says which database it uses.

### A test database for previews

Until previews have their own Supabase project, they use the real one and the strip warns in red that changes there change real leads. To give them their own:

1. Create a second Supabase project (the free plan is enough), for example `ts9-lead-tracker-previews`.
2. In its SQL editor, run `supabase/schema.sql`, then every file in `supabase/migrations/` in order.
3. Load the made-up leads: `SUPABASE_URL=<test project url> SUPABASE_SERVICE_ROLE_KEY=<test project service key> node scripts/seed.mjs supabase/sample-leads.json`.
4. Turn on email sign-up as in Setup step 2, create an account in a preview, set up its authenticator, and approve it in the test project with `insert into public.team_members (email) values ('you@example.com');`.
5. In Netlify, Site configuration > Environment variables, give each of these a different value for **Deploy Previews** and **Branch deploys** only, keeping production as it is:
   - `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`: the test project's address and anon key.
   - `SUPABASE_URL` and `SUPABASE_SECRET_KEY`: the same address and the test project's secret key, so the functions in previews use it too.
   - `VITE_PREVIEW_DATA`: `test`. The strip then says the preview has test data.
6. Re-run the latest deploy preview (Deploys > Trigger deploy) to pick the values up.

## Deploy (Netlify or Vercel)

Build command `npm run build`, output directory `dist`. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables. Only the anon key goes there.

## Loading existing leads

Lead data is kept out of git. Put your export in `seed/leads.json` (ignored by git) using the column names in `supabase/schema.sql`, then run:

```bash
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed.mjs seed/leads.json
```

The service-role key stays on your machine only.

## Security

- `netlify.toml` sets security headers (content security policy, HSTS, no framing). The theme script in `index.html` is allowed by its hash; if you change that script, update the hash in the policy. The policy also allows Google Fonts (`fonts.googleapis.com` and `fonts.gstatic.com`) for Montserrat; switching to another Google font needs no policy change. Do not put your Supabase project URL in `netlify.toml`: Netlify's secret scan fails the build on it.
- Run `supabase/migrations/009_require_two_step.sql` once the app with the two-step screens is live. From then on leads are only visible to approved emails that have entered an authenticator code.
- If someone loses their phone: Supabase > Authentication > Users > that person > remove their authenticator factor. They set up a new one at their next sign-in.
- Passwords need 10+ characters with upper case, lower case and a digit (Supabase > Authentication > Sign In / Providers > Email).
