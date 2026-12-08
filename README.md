# TS9 Lead Tracker

Shared month-to-month lead and bonus tracker. React, TypeScript, Tailwind CSS, Supabase (database and email sign-in).

- Bonus is 5% of fees paid on new clients. Repeat-client rows default to 0%. The rate is editable per lead.
- Big projects are over 3,000 sq ft; a size range counts by its top end. Everything else is smaller.
- Each lead can hold a phone and email so the team can call or write without opening Mailchimp. Only signed-in team members can read them. Mailchimp stays the master list for emails and texts.

## Setup

1. Create a Supabase project. In the SQL editor, run `supabase/schema.sql`.
2. Run `supabase/migrations/008_team_members.sql`. Then Authentication > Providers > Email: turn on "Allow new users to sign up" and keep "Confirm email" on. Anyone can create an account, but only emails in `public.team_members` can see leads. Approve someone with `insert into public.team_members (email) values ('name@example.com');` (lowercase).
3. Authentication > URL Configuration: set the Site URL to the deployed address (and add `http://localhost:5173` as a redirect for local work).
4. Copy `.env.example` to `.env` and fill in the project URL and the anon public key.

```bash
npm install
npm run dev
npm test
```

After `schema.sql`, also run the files in `supabase/migrations/` in order (they add the per-lead progress log).

Automatic lead and booking sync is described in `docs/AUTOMATION.md`.

## Deploy (Netlify or Vercel)

Build command `npm run build`, output directory `dist`. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables. Only the anon key goes there.

## Loading existing leads

Lead data is kept out of git. Put your export in `seed/leads.json` (ignored by git) using the column names in `supabase/schema.sql`, then run:

```bash
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed.mjs seed/leads.json
```

The service-role key stays on your machine only.
