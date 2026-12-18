# Owner checklist (both repos)

Only the steps the owner does by hand. Everything else (code, docs, test runs, visual checks) the agent does when
asked. Tick a box when it is done, or tell the agent and it ticks it. Updated December 18th, 2026.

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

- [ ] Turnstile, hidden field: on `/contact` fill name and phone, run
      `document.querySelector('input[name="website"]').value = 'x'` in the Console (F12), press Send. Pass: an error,
      and no new lead in Admin → Leads.
- [ ] Turnstile, too many requests: note your IP ("what is my IP"). On `/contact` send 6 times within an hour. Pass: the
      6th shows "You have sent several messages in the last hour…", and Admin → IP blocks → Refused requests shows
      your IP on those rows. On hold (December 18th, 2026): on the live site 7 sends got through and no refusal was
      listed, though the same test passes locally. Suspected cause: the live API reads the wrong visitor address
      when the browser calls Render directly. To check: does the IP in Admin → Visits match "what is my IP"?
- [ ] Destinations page: filter card A and gallery B, web `M1-11`, pushed December 18th, 2026 (branch
      `M1-11-DestinationsFilterAndGallery`). Open its pull request, merge the code in main with CI passed, then on the
      live site look at `/destinations` (search and Region in one row, "Sort by" above the cards) and one destination.
- [ ] Admin destinations "uploaded by" filter: API spec drafted December 18th, 2026
      (`docs/specs/M3-11-content-created-by-filter.spec.md`), for all four content lists. Approve it.
- [ ] Fix the Nathia Gali summary in Admin → Destinations: it ends with stray text (a "```markdown" block with blank
      lines), which shows in link previews and Google's description (found December 18th, 2026).
- [ ] `/transport` and `/hotels` on the live site: vehicle cards, the vehicle popup on a phone, real photos. Checked
      December 18th, 2026: nothing is published yet, so both show their empty state (fine at phone and laptop size,
      light and dark, no console errors). Publish vehicles and hotels, then check the cards and the popup.
- [x] Read `/privacy` and `/terms` and approve them (approved December 18th, 2026; "Last updated" set on web branch
      `M1-11-DestinationsFilterAndGallery`, live after that merge).
- [ ] A lawyer reads the two "not responsible" lines in `/terms`.
- [ ] One trip page in the Schema Markup Validator (validator.schema.org): no errors. No trip is published yet; the
      destination pages' data reads correctly (December 18th, 2026). Do this once a trip is published.
- [ ] Share a trip link in WhatsApp: the preview shows the photo and title. Waits for a published trip; a destination
      page already has the photo, title and description tags.

## 4. M2 sign-in and roles

- [ ] Google and Facebook: add the website's redirect addresses (`docs/reference/oauth-setup.md`), then sign in
      with each on the live site.
- [ ] Each role sees only its menu items; a customer who types `/admin` is refused; a staff member you invite signs
      in with the role you gave.

## 5. M3 to M6 live checks (one sitting, as the super admin plus one test user per role)

- [ ] M3: an operations user creates and publishes a full trip (5 days, inclusions, 2 departures); overlapping
      rate dates are refused with a clear message; a sales user can read but not change; only the super admin
      sees cost prices.
- [ ] M4: the same choices give the same total; changing a hotel rate later does not change an old quotation; the
      PDF shows the logo, number, items, total, validity and terms; a replaced share link no longer opens.
- [ ] M5: two test customers cannot open each other's data by changing the id in the address; staff see a new
      booking request at once; a new review is hidden until published; a customer cannot change another's review,
      or their own once published.
- [ ] M6: recording a payment gives a receipt number and a PDF; an operations user cannot see payments.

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
