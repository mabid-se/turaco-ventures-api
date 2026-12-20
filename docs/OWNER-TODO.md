# My to-do (owner only)

Short version of `docs/OWNER-CHECKLIST.md`, made December 19th, 2026. Tick the item there too when done.
Anything not listed here, the agent does when asked.

## A. Quick wins (about 30 minutes)

- [x] **Approve spec M3-11.** Approved December 19th, 2026.
- [x] **Merge API M3-11.** Merged December 20th, 2026 (pull request #100).
- [x] **Web "Added by" spec.** Approved December 20th, 2026.
- [x] **Merge web M3-10.** Merged December 20th, 2026 (pull request #96).
- [ ] **Live check "Added by".** When Vercel shows Ready: Admin → Destinations, add a test destination, filter
      "Added by" with your name. Pass: only it shows, with "Added by <your name>" under its name. Then archive it.
- [ ] **Hidden-field test.** On the live `/contact`:
  1. Fill name and phone.
  2. Press F12, open Console, paste: `document.querySelector('input[name="website"]').value = 'x'`
  3. Press Send.
  4. Pass: you see an error, and no new lead shows in Admin → Leads.
- [ ] **Lawyer.** Send the two "not responsible" lines in `/terms` to a lawyer.

## B. Publish content first

- [ ] **Publish hotels and vehicles** in Admin.
  - Then on the live `/hotels` and `/transport`: cards show real photos, the vehicle popup works on your phone.
- [ ] **Publish one trip.** Then:
  1. Paste the trip link into validator.schema.org. Pass: no errors.
  2. Send the trip link in WhatsApp. Pass: preview shows photo and title.
  3. Run Lighthouse on it (F12 → Lighthouse, mobile). Pass: accessibility 90+, SEO 90+.

## C. Sign-in and roles

- [ ] **Google and Facebook sign-in.** Add the redirect addresses (`docs/reference/oauth-setup.md`).
      Sign in with each on the live site.
- [ ] **Make test users**, one per role (operations, sales, customer), plus a second customer.
- [ ] **Roles check.** Each role sees only its menu. A customer who types `/admin` is refused.
      An invited staff member gets the role you gave.

## D. One sitting with the test users (M3 to M6)

- [ ] **M3 trips:** operations creates and publishes a 5-day trip with inclusions and 2 departures.
      Overlapping rate dates are refused. Sales can read but not change. Only you see cost prices.
- [ ] **M4 quotes:** same choices give the same total. Changing a hotel rate later does not change an old quote.
      PDF shows logo, number, items, total, validity, terms. A replaced share link stops opening.
- [ ] **M5 customers:** customer 1 cannot open customer 2's data by changing the id in the address.
      Staff see a new booking request at once. A new review stays hidden until published.
- [ ] **M6 payments:** recording a payment gives a receipt number and PDF. Operations cannot see payments.

## E. Launch setup (accounts and dashboards)

Guide: `docs/reference/deployment-runbook.md`.

- [ ] **Sentry (API):** create project `turaco-api`, put `SENTRY_DSN` on Render (runbook section 5).
- [ ] **Sentry (website):** follow `web: docs/specs/M7-03-error-tracking-and-analytics-sentry-setup.md`.
- [ ] **Uptime monitor** on `/api/v1/health`, every 60 minutes (runbook section 3).
- [ ] **Database user** `turaco_app` on Neon; point Render's `DATABASE_URL` at it (runbook section 6).
- [ ] **Backups:** set up, run once by hand, then do the restore drill (`docs/reference/backup-and-restore.md`).
- [ ] **Maintenance page:** switch it on once on a preview (`web: docs/specs/M7-04-error-pages-maintenance-guide.md`).
- [ ] **Consent banner:** on a preview, VPN in Germany shows it; from Pakistan it does not.
- [ ] **Devices:** follow `web: docs/specs/M7-06-device-testing-checklist.md`
      (your Android, a borrowed iPhone; Chrome, Edge, Firefox).
- [ ] **Website test accounts:** add four test staff on the development database, put them in
      `web: .maestro/env/env`, add `E2E_SEED_PASSWORD` as a GitHub secret. Then tell the agent to run the flows.

## Suggested order

A → C → B → D → E. A is quick. C gives you the test users that B and D need.
