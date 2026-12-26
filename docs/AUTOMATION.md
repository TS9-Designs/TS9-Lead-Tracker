# Automatic leads and bookings

Two Netlify functions keep the tracker current without anyone typing:

| Function | Address | Called by | What it does |
|---|---|---|---|
| `cal-webhook` | `/api/cal-webhook` | Cal.com | Sets Call booked and the call date, logs it in Progress, handles reschedules and cancellations. Creates a lead if the name is not found. |
| `lead-intake` | `/api/lead-intake` | Make | Adds each new Meta lead (name, size, type, place, start timing), works out big or small, and skips a lead it already has. |
| `sms-reply` | `/api/sms-reply` | Whatever forwards Mailchimp's "new text message" alert | Saves the reply to the Replies page, ties it to the lead, and adds "Replied by text: ..." to that lead's progress. |

`lead-intake` only reads the fields listed below; anything else Make sends is dropped. Email and phone are stored so the team can reach a lead from the tracker. `cal-webhook` stores the booker's email (and phone if Cal.com sends one) when it creates a lead or when the lead has none.

## 1. Run the database changes

In the Supabase SQL editor, run `supabase/migrations/003_external_id.sql` (after `002`).

## 2. Create two secrets

Run this twice in a terminal and keep the two results (one for Cal.com, one for Make):

```bash
openssl rand -hex 32
```

## 3. Add environment variables in Netlify

Site configuration > Environment variables:

| Name | Value |
|---|---|
| `SUPABASE_URL` | The Supabase project URL, with no path on the end |
| `SUPABASE_SECRET_KEY` | The Supabase secret key (`sb_secret_...`). Server only. Never add a `VITE_` prefix. |
| `CAL_WEBHOOK_SECRET` | First secret from step 2 |
| `INTAKE_SECRET` | Second secret from step 2 |
| `RESEND_API_KEY` | Optional. Resend API key, used to email a person when a request is sent to them or they are @mentioned in an update, to tell the rest of the team when a client pays, and for the Monday summary. Without it, requests and mentions only show in the tracker, and no payment or summary emails are sent. |
| `NOTIFY_FROM` | Optional. The sender for those emails, on a domain verified in Resend, for example `TS9 Tracker <tracker@ts9designs.com>` |
| `WEEKLY_TO` | Optional. Who gets the Monday summary, the name it greets them by, and which version: `owner` (the calls first, then the money), `marketing` (the leads, ads and bonus first) or, left off, everything. For example `Nadif <nadif@ts9designs.com> owner, team <info@ts9designs.com>`, which is the default. |
| `MAILCHIMP_API_KEY` | Optional. A Mailchimp API key (ends in `-us22` or similar). Shows audience size and recent email results on the dashboard. Server only. |
| `META_ACCESS_TOKEN` | Optional. A Meta system user token with the `ads_read` permission. Shows ad spend, form leads and cost per lead on the dashboard. Server only. |
| `META_AD_ACCOUNT_ID` | Optional. The ad account number, without `act_`. Defaults to the TS9 account. |
| `WEBSITE_INTAKE_SECRET` | Optional. Lets the website's form Worker add contact and estimate requests as leads with the source "Website", with a note of how the visitor reached the site (see section 7). Set the same value on the Worker as `TRACKER_INTAKE_SECRET`. |
| `APP_URL` | Optional. The tracker address put in the email. Defaults to the Netlify address. |
| `VAPID_PUBLIC_KEY` | Optional. Turns on phone alerts. Make the pair once with `npx web-push generate-vapid-keys`. |
| `VAPID_PRIVATE_KEY` | Optional. The other half of that pair. Server only. Changing the pair turns alerts off on every device until each person turns them on again. |

Then Deploys > Trigger deploy so the functions pick them up.

When someone saves a payment amount on a lead, everyone else on the team gets a short email with the amount, the total paid so far and, for marketing, the bonus from it. Each payment is announced once; `supabase/migrations/018_payment_notices.sql` keeps track of what was already announced. It is the `notify-payment` function.

With the two `VAPID_` keys set and `supabase/migrations/023_push_subscriptions.sql` run, each person can turn on phone alerts in Settings. A request or @ mention, and a client's payment, then also arrive as an alert on every device they turned it on for, even with the tracker closed. Tapping one opens the lead. On an iPhone, alerts need iOS 16.4 or later and the tracker added to the Home Screen (Share > Add to Home Screen); Settings explains this. Settings also sends a test alert. The `push` function hands out the public key and sends the test; `notify-request` and `notify-payment` send the real ones.

With `RESEND_API_KEY` and `NOTIFY_FROM` set, a summary email goes out every Monday at 8am New York time (9am in summer): last week's new leads and payments, the coming week's calls, who needs a follow-up, and how the ads and emails did. Each person gets their own copy that greets them by name: the owner's opens with his calls, marketing's with the new leads and the bonus. It goes to Nadif and info@ unless `WEEKLY_TO` lists who should get it, as `Nadif <nadif@ts9designs.com> owner, team <info@ts9designs.com>, Martin <martin@example.com> marketing`. It is the `weekly-summary` function; to send one now, open it under Logs > Functions in Netlify and choose Run now.

## 4. Cal.com webhook

Cal.com > Settings > Developer > Webhooks > New:

- Subscriber URL: `https://tracker.ts9designs.com/api/cal-webhook`
- Triggers: Booking created, Booking rescheduled, Booking cancelled
- Secret: the `CAL_WEBHOOK_SECRET` value

Use the test ping to check it answers. Bookings are matched to leads by name (the tracker has no emails), so a misspelled name creates a second row that can be merged by hand.

## 5. Make scenario for Meta leads

1. New scenario. Module 1: **Facebook Lead Ads > Watch Leads**. Connect the TS9 page and choose the lead form.
2. Module 2: **HTTP > Make a request**.
   - URL: `https://tracker.ts9designs.com/api/lead-intake`
   - Method: POST
   - Headers: `x-intake-secret` = the `INTAKE_SECRET` value
   - Body type: Raw. Content type: JSON (application/json)
   - Request content:

```json
{
  "externalId": "{{1.id}}",
  "leadDate": "{{formatDate(1.createdTime; "YYYY-MM-DD"; "America/New_York")}}",
  "name": "{{1.fullName}}",
  "size": "<Project Size answer>",
  "email": "<Email answer>",
  "phone": "<Phone answer>",
  "type": "<Project Type answer>",
  "location": "<Where is your project located answer>",
  "start": "<When would you like to start answer>",
  "scope": "<Is this for MEP answer>"
}
```

Replace each `<...>` by clicking the field and choosing the matching form answer from module 1's output. Run the scenario once on a real lead first so Make can show those answers. Also map `email` and `phone` from the form's email and phone answers.

3. Set the schedule (every 15 minutes is plenty) and turn the scenario on.
4. Check the response of the HTTP module: `{"added":true,...}` for a new lead, `{"duplicate":true}` for one already there.

Leads already in the tracker are not affected. Only leads that come in after the scenario is on are added.

## 6. Text replies (the Replies page)

Mailchimp has no way to push an inbound text to another system, but it emails info@ts9designs.com for every reply ("There's a new text message in your inbox"). The Replies page is fed from that email.

1. Run `supabase/migrations/029_sms_replies.sql` in the Supabase SQL editor.
2. Something has to turn each alert email into a call to `POST https://tracker.ts9designs.com/api/sms-reply`, with the header `x-intake-secret` set to the `INTAKE_SECRET` value (the same secret `lead-intake` uses) and this JSON body:

```json
{
  "name": "the contact name shown in the alert",
  "body": "the full text of the reply",
  "link": "the View Message link from the alert, unchanged",
  "receivedAt": "2026-12-23T23:58:10Z"
}
```

`name` and `link` are optional but `body` is required. The tracker reads the conversation id out of `link` (including through Mailchimp's click-tracking wrapper), so once a conversation is tied to a lead, its later replies follow that lead even if the alert shows only a phone number. `receivedAt` defaults to now. Sending the same alert twice saves one reply.

What the tracker does with each reply:

- One lead has that name, or the conversation is already tied to a lead: the reply is saved against it and "Replied by text: ..." is added to its progress.
- Several leads share the name, or none does: the reply waits on the Replies page with buttons to pick the lead. Nothing is written to any lead until someone picks.
- A reply that is only STOP (or unsubscribe, cancel, end, quit) is marked Opted out, and "Texted STOP, so no more texts." is noted on the lead. It does not change Mailchimp: the contact is already unsubscribed there.

The Replies page lists what is waiting, oldest first, with the lead's stage and last note. Done moves a reply out of the list; Reopen brings it back. The sidebar shows how many are waiting.

How the alert email reaches the endpoint is the one part not built here. Outlook (or the shared mailbox) can forward the alert to an inbound address that runs a small script to fill in the JSON above, such as a Cloudflare Email Worker. Check first that the Microsoft 365 tenant allows automatic forwarding to external addresses; its outbound spam policy can block it.

## 7. Website page (Clarity numbers next to leads)

The Website page shows traffic from Microsoft Clarity beside the leads in the tracker.

1. Run `supabase/migrations/030_site_snapshots.sql` in the Supabase SQL editor.
2. In Clarity, open the dashboard, pick the dates, and export it as CSV.
3. In the tracker, open Website and choose Import Clarity CSV. Each date range is saved; importing the same range again replaces it, and earlier imports are listed at the bottom.

Only the totals and lists from the export are saved. Clarity's per-user ids are dropped; sessions are kept only as a count by country. The page notes sessions on local test addresses (127.0.0.1, localhost) and the busiest country, because the team's own visits count as sessions unless a device is marked with `?ts9_internal=1` on the website.

Clarity's export covers only the busiest pages and referrers, so the local-testing figure is a minimum.

### Where website leads came from

Run `supabase/migrations/032_came_from.sql` once, before deploying the version of the app that saves it. Until it has run, website leads still arrive, without the note (the function logs a reminder).

The website notes how each visitor arrived (`assets/js/ts9-mailer.js` in the website repo): the referring site's host, the page they landed on, any `utm_` campaign tags and the name of an ad or email click id, for their first arrival and their latest arrival through a link. Visitors who decline cookies or send Global Privacy Control are not noted. The form Worker passes the note on as `cameFrom`, and `lead-intake` keeps it in `leads.came_from`.

`src/lib/cameFrom.ts` sorts each arrival into a channel with the same rules the Website page uses for Clarity's referrers (`channelOf` in `src/lib/clarity.ts`), and campaign tags win over the referrer. The lead window shows the channel under Project as "Came from", plus "First visit" when that was different, and the lead's first progress line ends with it ("Lead came in through the website form, from Google."). The Website page lists website leads by channel next to Clarity's visits from the same place.

Texts and emails only show up as such when their links carry campaign tags, since apps send no referrer: `utm_medium=sms` for texts and `utm_medium=email` for emails. Mailchimp's Google Analytics link tracking, in a campaign's settings, tags every link in that email. An untagged link from a text counts as Typed in or unknown.

## 8. Competitors page (weekly check of rivals' sites)

Run `supabase/migrations/031_competitors.sql` once in the Supabase SQL editor. It adds the `competitors` and `competitor_changes` tables, with TS9's row and five rivals as their sites read on Dec 23, 2026.

The Competitors page shows one table: MEP price, full set price, turnaround, states and stamps, and how a buyer gets a price. Anyone on the team can edit a row's facts; each edit is kept, and the old value shows under the new one for a week.

`competitor-check` runs every Monday at 13:00 UTC. For each rival it reads the pages listed in its `pages` column, compares their words with last week's, and notes on the row whether a page changed, which dollar amounts appeared or went away, or that a page could not be loaded. The first run only records a starting point. It does not change the facts: someone checks the site and edits the row. It needs only `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.

The watched pages are set in the database, not on the page. To change them, update `pages` in the Supabase table editor (https addresses only).

## Rotating a secret

Change the value in Netlify and in Cal.com or Make, then trigger a deploy.
