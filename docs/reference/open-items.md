<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 14. Open items to verify before building

- **Hosting for NestJS:** decided November 1st, 2026 (M0-07 revision 1): Render, free plan with an uptime ping on `/api/v1/health/live` until the business moves it to a paid always-on plan. Google Cloud Run (not free in practice) and Oracle Cloud (no free capacity, server upkeep) were dropped.
- **Database:** confirm Neon's current free limits (storage, compute, branching) and backup options on the free plan. Supabase is an alternative; free projects can pause when idle.
- **Better Auth + NestJS:** resolved in M2-01 (November 9th, 2026): no integration package; Better Auth 1.7.18 is mounted as Express middleware at `/api/auth/*` with the Prisma adapter, Google and Facebook. Production `BETTER_AUTH_URL` settled November 16th, 2026: `https://turacoventures.vercel.app` on Render, because the web's Next.js rewrites (web spec M2-00) forward `/api/auth/*` and `/api/v1/*` to this API. Still open: the Google and Facebook redirect URIs on the web origin (web M2-02), and `render.yaml` listing the auth variables.
- **File storage:** choose Supabase Storage or Cloudflare R2 and confirm free limits.
- **PDF generation approach:** pick a library that renders on the chosen host (headless-browser approaches can be heavy on free tiers; PDFKit is lighter).
- **Email provider:** confirm Resend's free limits and sender domain requirements.
- **WhatsApp automation (later):** the WhatsApp Cloud API could push incoming messages into leads; it needs Meta business verification and a dedicated number. Leave a `source = whatsapp` value and a `notifications` module placeholder now.
- **Urdu text in PDFs:** if Urdu ever needs to appear inside PDFs, a suitable font and right-to-left support will be required. For now Urdu is only in the copyable WhatsApp text.
- **TODO: more than one departure city per trip** (owner, November 13th, 2026): `trip.start_city` holds one city today. A northern trip that leaves Lahore passes Islamabad on the way and picks up clients there, so a trip should hold a list of departure (pickup) cities, for example Lahore and Islamabad, to reach more visitors. Needs a schema change, the public trip DTOs (`startCity` to a list, or a new `departureCities[]`), the M3 trip form and the quote form's starting city. Until then the web shows the one `startCity` (web spec `M1-04-trips-list-and-detail`).
