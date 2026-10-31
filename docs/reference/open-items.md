<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 14. Open items to verify before building

- **Hosting for NestJS:** decided November 1st, 2026 (M0-07 revision 1): Render, free plan with an uptime ping on `/api/v1/health/live` until the business moves it to a paid always-on plan. Google Cloud Run (not free in practice) and Oracle Cloud (no free capacity, server upkeep) were dropped.
- **Database:** confirm Neon's current free limits (storage, compute, branching) and backup options on the free plan. Supabase is an alternative; free projects can pause when idle.
- **Better Auth + NestJS:** confirm the current recommended integration package and that it supports Prisma, Google and Facebook.
- **File storage:** choose Supabase Storage or Cloudflare R2 and confirm free limits.
- **PDF generation approach:** pick a library that renders on the chosen host (headless-browser approaches can be heavy on free tiers; PDFKit is lighter).
- **Email provider:** confirm Resend's free limits and sender domain requirements.
- **WhatsApp automation (later):** the WhatsApp Cloud API could push incoming messages into leads; it needs Meta business verification and a dedicated number. Leave a `source = whatsapp` value and a `notifications` module placeholder now.
- **Urdu text in PDFs:** if Urdu ever needs to appear inside PDFs, a suitable font and right-to-left support will be required. For now Urdu is only in the copyable WhatsApp text.
