# Owner checklist (both repos)

Only the steps the owner does by hand. Everything else (code, docs, test runs, visual checks) the agent does when
asked. Tick a box when it is done, or tell the agent and it ticks it. Updated December 31st, 2026.

Paths starting `web:` are in the `turaco-ventures` repo; the others are in this repo.

## 1. Now: release the open work

- [x] Web `M1-08-m1-close-out` (branch `M1-08-M1CloseOut`): review, then merge the code in main with CI passed.
- [x] API `M1-10-remove-public-start-city` (branch `M1-10-RemovePublicStartCity`): only after the web above is live,
      review, then merge the code in main with CI passed.

## 2. Rich text and scrollbars (API M7-11, web M7-15 and M7-16 are merged)

1. [x] Open `web: docs/design/mockups/m7-15-rich-text-editor.html` in a browser; reply "approved" or the changes.
2. [x] Say OK to the new package Tiptap 3 (free), which replaces `@mdxeditor/editor` and `react-markdown`.
3. [x] Ask the agent to build web M7-15 (built December 18th, 2026, with M7-16 thin scrollbars).
4. [x] On your computer, convert the development database once (PowerShell, API folder):
       `npm run db:convert-rich-text`. Then review web branch `M7-15-16-RichTextEditor-Scrollbars` in Chrome, light and dark: edit a destination's
       Description in Edit details (each tool, a table, a photo), then look at the scrollbar in that dialog and on a long
       admin list. Confirm the "Build changes" in `web: docs/specs/M7-15-rich-text-editor.spec.md`. Then merge the code
       in main with CI passed (merged December 18th, 2026).
5. [x] When Vercel shows the release as Ready, convert production once (PowerShell, API folder): set
       `$env:DIRECT_URL = "<production direct URL from Neon>"`, run `npm run db:convert-rich-text`, then
       `Remove-Item Env:DIRECT_URL`. A second run changes nothing, so it is safe (run December 18th, 2026: 0
       rows needed converting; live descriptions were already HTML).

## 3. M1 public website

- [x] Turnstile, hidden field: on `/contact` fill name and phone, fill the hidden `website` box from the Console
      (F12) so the form notices (set the value with the native setter, then send an `input` event), press Send.
      Pass: an error, and no new lead in Admin → Leads (passed December 20th, 2026: the API answered 400, the form
      showed an error, reset the check and kept the typed data).
- [x] Turnstile, too many requests: the 6th send in an hour is refused with "You have sent several messages in the
      last hour…", and Admin → Blocked addresses → Refused requests lists it (3 rows, December 18th, 2026). The
      visitor's IP is read correctly (Admin → Visitors matches "what is my IP"). The hourly count restarts when the API
      redeploys.
- [x] Destinations page: filter card A and gallery B, web `M1-11`, merged December 18th, 2026 (pull request #95).
      Checked live the same day: search and Region in one row, "Sort by" above the cards, one photo fills the row.
- [x] Admin destinations "uploaded by" filter: API spec `M3-11-content-created-by-filter` approved December 19th,
      2026, for all four content lists.
- [x] API `M3-11` merged December 20th, 2026 (pull request #100). Render applies the new migration on deploy.
- [x] Web "Added by" filter: spec `M3-10-content-added-by-filter` approved December 20th, 2026 (Q1 A, Q2 A).
- [x] Web `M3-10` merged December 20th, 2026 (pull request #96).
- [x] Live check: when Vercel shows the release as Ready, open Admin → Destinations, add a test destination, then
      filter by "Added by" with your name. Pass: only it shows, and its row reads "Added by <your name>". Then
      archive it (it stays a draft, so the website never shows it). Passed December 20th, 2026.
- [x] Fix the Nathia Gali summary in Admin → Destinations (stray "```markdown" text; fixed December 18th, 2026).
- [x] `/transport` and `/hotels` on the live site: vehicle cards, the vehicle popup on a phone, real photos.
      Passed December 20th, 2026 with published vehicles and hotels, on laptop and phone. Later (agent, web): more
      padding inside the dialogs on phones.
- [x] Read `/privacy` and `/terms` and approve them (approved December 18th, 2026; "Last updated" is live).
- [x] A lawyer reads the two "not responsible" lines in `/terms` (sent to the lawyer December 20th, 2026; tell the
      agent if the lawyer asks for changes).
- [ ] One trip page in the Schema Markup Validator (validator.schema.org): no errors. No trip is published yet; the
      destination pages' data reads correctly (December 18th, 2026). Do this once a trip is published.
- [ ] Share a trip link in WhatsApp: the preview shows the photo and title. Waits for a published trip; a destination
      page already has the photo, title and description tags.

## 4. M2 sign-in and roles

- [x] Google and Facebook: add the website's redirect addresses (`docs/reference/oauth-setup.md`), then sign in
      with each on the live site (sign-up and sign-in with both work; checked by the owner about November 2026).
- [x] Each role sees only its menu items; a customer who types `/admin` is refused; a staff member you invite signs
      in with the role you gave. Passed December 20th, 2026: all five staff menus match the web's rules, and a
      customer at `/admin` gets the 403 page.
- [ ] Customer account tabs (My trips, My quotes, My bookings) show "Something went wrong", then work on Try again
      (December 20th, 2026). Cause found (browser, not the API): the Console shows "TypeError: i is not a
      function"; `web: src/app/(public)/account/_components/AccountTabs.tsx` line 20 returns the result of
      `scrollIntoView` from a `useEffect`, and React calls it as a clean-up when you change tab. Fixed in the web
      repo December 20th, 2026 (uncommitted, on branch `ContentUpdate`; owner asked to skip a spec for this
      one-line fix). Merge it, then check live: click every account tab in a row, no error.

## 5. M3 to M6 live checks (one sitting, as the super admin plus one test user per role)

- [ ] M3: an operations user creates and publishes a full trip (5 days, inclusions, 2 departures); overlapping
      rate dates are refused with a clear message; a sales user can read but not change; only the super admin
      sees cost prices. December 20th, 2026: the operations user published a full trip (passed); the other three
      are still to check.
- [ ] M4: the same choices give the same total; changing a hotel rate later does not change an old quotation; the
      PDF shows the logo, number, items, total, validity and terms; a replaced share link no longer opens.
- [ ] M5: two test customers cannot open each other's data by changing the id in the address; staff see a new
      booking request at once; a new review is hidden until published; a customer cannot change another's review,
      or their own once published.
- [ ] M6: recording a payment gives a receipt number and a PDF; an operations user cannot see payments.

## 5b. Full test and new requests (December 27th, 2026)

- [ ] Run the full test of every role: `docs/reference/full-test-flow.md`. It also covers the section 5 checks.
- [x] Answer the open questions in `docs/milestones/M9-owner-requests.md` (done December 27th, 2026).
- [x] Choose the stamp and signature for the receipt (M9-11): stamp B and signature 3, December 27th, 2026.
- [ ] Have the physical stamp made from `docs/design/stamp/stamp-b-signature-black.svg`, 45 or 50 mm wide. Ask for a paper proof first.
- [ ] Keep a private backup of `docs/signatures/`: it is not in git.
- [ ] M9-03: when its web part is live, not earlier, follow `docs/reference/google-contacts-setup.md`. Then, on one test lead: add it,
      change its name and press "Update contact", delete the contact in Google and reopen the lead (the button is back).

- [ ] Web `M9-05-fresh-lists-after-save` (merged December 29th, 2026, pull request #100). Quick check on the live site, without
      reloading: rename a destination, then open Add trip (the picker shows the new name); add a payment, then open
      Reports; publish a change to a trip, then open its public page.
- [ ] Web `M9-06-dialog-margin` (merged December 29th, 2026, pull request #100). Quick check on your phone and a tablet: open
      Request a quote, Invite staff, More filters and an "Archive this?" question; each has empty space on every side.
- [x] M9-10: mountain photo for quotations with no trip, destination, hotel or vehicle photo: the owner's own photo of
      Murree (December 29th, 2026).
- [x] M9-12: spec approved, Q1 A and Q2 A (December 28th, 2026).
- [x] Web `M9-10-hide-service-prices`: merged December 29th, 2026 (pull request #100). Live check of a share link passed the same
      day: service names and one total. My quotes is checked in the full test (7.8).
- [x] API M9-10 and M9-12: merged December 29th, 2026 (pull request #103). Live check passed: the PDF shows the trip's or
      destination's photo.
- [x] API M9-10 readable PDF header: merged December 29th, 2026 (pull request #104). The owner saw it live.
- [x] Web `M9-10-quotation-plan`: merged December 31st, 2026 (web pull request #101).
- [ ] M9-10 plan, when that merge is live: do part 7 of `docs/reference/full-test-flow.md`.
- [ ] M9-10 plan, when that merge is live: on your phone, open Create quotation and go through the three short Plan steps.
- [ ] M9-10: before using it on your computer, run `npx prisma migrate dev` once (it only adds columns and tables).
- [x] M9-11: spec approved, Q1 C, all others A (December 30th, 2026).
- [x] M9-11: review branch `M9-11-BookingReceipt`, then merge the code in main with CI passed.
- [x] M9-11, signed stamp: make the private Cloudflare bucket, upload the stamp and enter three settings on Render. Steps:
      `docs/reference/storage-setup.md`, section 9. Until then receipts are made with the unsigned stamp.
- [ ] M9-11: before using it on your computer, run `npx prisma migrate dev` once (it adds one empty column).
- [x] M9-01 (API): merged December 31st, 2026 (pull request #109).
- [x] Web M9-11 and M9-01: both specs approved December 31st, 2026, Q1 A to Q4 A (`web: docs/specs/M9-11-lead-profession.spec.md`,
      `web: docs/specs/M9-01-trip-cost-calculator.spec.md`).
- [ ] Web `M9-11-lead-profession` (web branch `M9-11-LeadProfession`): look at the Profession field on Add lead and on a lead's
      page (there was no mockup), then merge the code in main with CI passed.
- [ ] M9-11 profession, when that merge is live: do step 6.9 of `docs/reference/full-test-flow.md`.
- [ ] M9-01: before using it on your computer, run `npx prisma migrate dev` once (it adds four empty tables).
- [x] M9-02 and M9-03 (API): merged December 31st, 2026 (pull request #112).
- [ ] M9-02 and M9-03: before using them on your computer, run `npx prisma migrate dev` once (it gives saved items their readable ids and
      adds one empty table).
- [x] M9-04 and M9-09: specs approved, all six A (December 31st, 2026).
- [x] M9-04 and M9-09 (API): merged December 31st, 2026 (pull request #113).
- [ ] M9-13 (faster tests): branch `M9-13-FasterTests`. Merge the code in main with CI passed.
- [ ] M9-04: before using it on your computer, run `npx prisma migrate dev` once (it adds one empty table).
- [ ] M9-09: when its web part is live, not earlier, follow `docs/reference/storage-setup.md`, section 10 (a private bucket, three settings
      on Render, then one command that moves the old receipts).
- [ ] M9-04: when its web part is live, upload a test photo in the gallery, then remove it for good. In Cloudflare the file is gone too.

## 6. M7 launch setup

- [ ] Sentry for the API: create project `turaco-api`, set `SENTRY_DSN` on Render (runbook section 5). For the
      website: `web: docs/specs/M7-03-error-tracking-and-analytics-sentry-setup.md`.
- [ ] Uptime monitor on `/api/v1/health`, every 60 minutes (runbook section 3).
- [ ] App database user `turaco_app` on Neon, and Render's `DATABASE_URL` pointed at it (runbook section 6).
- [ ] Backups: the setup, one manual run, then the restore drill (`docs/reference/backup-and-restore.md`).
- [ ] Maintenance page: switch it on once on a preview (`web: docs/specs/M7-04-error-pages-maintenance-guide.md`).
- [ ] Consent banner: on a preview, with a VPN in Germany the banner shows; from Pakistan it does not.
- [ ] Devices: run `web: docs/specs/M7-06-device-testing-checklist.md` (your Android, a borrowed iPhone; Chrome,
      Edge, Firefox). It includes filling a quote request on a phone in about 2 minutes.
- [ ] Lighthouse on the live site (Chrome, F12 → Lighthouse, mobile): accessibility 90+ and SEO 90+ on `/` and
      one trip page. December 18th, 2026: `/` and a destination page score 100 and 100 (performance 61 and 66); the
      trip page waits for a published trip.
- [ ] Test accounts for the automatic website tests: add four test staff on the development database, put them in
      `web: .maestro/env/env`, and add `E2E_SEED_PASSWORD` as a GitHub secret (web `M7-05`). Then the agent runs
      the remaining flows.
- [x] Vendor photos: B, links only for now (owner, December 17th, 2026).

## Done

- Render deploys start again (December 16th, 2026: `CORS_ORIGINS` holds `https://` origins only).
- Turnstile: both hostnames, widget, quote requests, form reset, duplicate message, retry and clean-up.
- M1-01 and M1-04 checks; the M1-02 contact send (local).
- The About page figures (December 16th, 2026): 2018, 235 trips, 7,380 travellers, 14 destinations.
