# M1-04 quote request and contact notes

Date: November 6th, 2026
Spec: `docs/specs/M1/M1-04-quote-request-and-contact.spec.md`

## Open questions and owner decisions

1. **Scope split (M1-04 vs M1-05)**
   - Decision: M1-04 excludes quick quote creation; quotation writes start in M1-05.
   - Reason: smaller and safer slice first (lead capture + spam/duplicate/idempotency), then pricing and quotation behavior in the next slice.

2. **`201` response body shape**
   - Decision: keep response minimal as `{ data: { leadId, requestType } }`.
   - Reason: enough for website thank-you flow and avoids exposing extra lead details.

3. **Anti-spam field names from web**
   - Decision: use `turnstileToken` and honeypot field `website` (must be empty).
   - Reason: simple contract and explicit validation.

4. **Lead-to-user linkage timing**
   - Decision: in M1-04 keep `lead.userId = null`; implement authenticated linkage and full alignment in M2.
   - Reason: M2 is the authentication milestone and will include the proper guard/session behavior.

5. **Per-IP form throttle value**
   - Decision: `5` requests per hour per IP per route for `POST /public/quote-requests` and `POST /public/contact`.
   - Reason: requirement asks for a small hourly limit; this is strict for abuse while still usable with Turnstile.

## Follow-up reminder

- Re-check these decisions in M2 during auth alignment, especially user linkage and any needed throttle tuning from real traffic.
