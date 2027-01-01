# M1-04 Quote requests and contact form

Status: implemented
Implemented: November 6th, 2026
Repo: api
Related spec: none
Approved: November 6th, 2026
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Add two public write endpoints (`POST /api/v1/public/quote-requests` and `POST /api/v1/public/contact`) so the website can save leads safely, block spam, prevent duplicate open quote requests, and support safe retries with `submission_key`.

## Non-goals

- No quick quotation creation in this slice (planned for M1-05).
- No admin leads inbox, assignment, or status-management endpoints (M2+).
- No customer login/onboarding flows (M2).
- No seed-content expansion (M1-06).

## Acceptance criteria

- AC-1 Given the API is running, when `POST /api/v1/public/quote-requests` is called without login and with a valid payload, then it returns `201`, creates exactly one lead with `source = website` and `status = new`, and creates no quotation in this slice.
- AC-2 Given the API is running, when `POST /api/v1/public/contact` is called without login and with a valid payload, then it returns `201` and creates exactly one lead with `requestType = general`, `source = website`, and `status = new`.
- AC-3 Given a quote request payload, when per-request-type rules are validated (`trip`, `hotel`, `transport`), then invalid combinations are rejected with `400` in the standard error shape.
- AC-4 Given quote request travel dates, when validation runs, then start date in the past (Pakistan date) is rejected, end date before start date is rejected, and `days` is derived from the dates when both dates are present.
- AC-5 Given a quote request with chosen hotels or vehicles, when data is saved, then only published and non-archived items are accepted and chosen items are persisted as `lead_item` rows.
- AC-6 Given a phone country code and phone number, when the lead is saved, then the stored phone value is normalized to one E.164 format so the same number always matches.
- AC-7 Given an open website quote request already exists, when another quote request with the same duplicate keys arrives, then the endpoint returns `409`, saves no new lead, and adds one system `lead_note` on the existing open lead.
- AC-8 Given a quote request includes a `submission_key` that already exists, when the same request is retried, then the endpoint returns the first successful `201` response and does not create a second lead.
- AC-9 Given public form abuse controls, when Turnstile token verification fails or honeypot is filled, then the endpoint returns `400`; and when per-IP form limit is exceeded, then it returns `429`.
- AC-10 Given two identical quote requests are sent at nearly the same time, when duplicate detection and insertion run, then at most one new lead is created (transaction + per-phone lock), and the other request gets `409` (or idempotent `201` when same `submission_key`).
- AC-11 Given Swagger export runs, when `npm run openapi:export` is executed, then `openapi.json` includes both new endpoints, request DTOs, response DTOs, and enums used by the website form.

## Affected modules

- `src/public/leads/public-leads.module.ts` (new).
- `src/public/leads/public-leads.controller.ts` (new public write routes).
- `src/public/leads/public-leads.service.ts` (new orchestration for create + duplicate checks + idempotency).
- `src/public/leads/dto/*` (quote request and contact request DTOs + response DTOs).
- `src/public/leads/public-leads.logic.ts` + `.spec.ts` (pure helper rules: date/day calculations, normalized duplicate keys, destination-text normalization).
- `src/common/phone/*` (normalization helper to E.164; shared and unit-tested).
- `src/common/turnstile/*` (verification abstraction; external call faked in HTTP tests).
- `src/app.module.ts` (import the new public leads module).
- `prisma/schema.prisma` (lead and lead-item tables/enums needed for this slice).
- `prisma/migrations/<timestamp>_m1_04_quote_request_and_contact/*` (new migration).
- `test/public-lead-capture.e2e-spec.ts` (new HTTP tests).
- `test/factories/public-content.factory.ts` (add helpers for leads and selected items test setup).
- `openapi.json` (regenerated after endpoint addition).

## API contract

- Method/path: `POST /api/v1/public/quote-requests`
  - Auth: public.
  - Throttle (decision): `5` requests per hour per IP on this route.
  - Request body (planned):
    - spam controls: `turnstileToken: string`, `website?: string` (honeypot, must be empty)
    - idempotency: `submissionKey: string` (UUID)
    - lead basics: `name`, `countryCode`, `phoneNumber`, `adults`, optional `children`, `email`, `city`, `preferredContact`, `category`, `notes`
    - request type: `requestType` (`trip` default, `hotel`, `transport`)
    - trip options: `tripId?`, `departureId?`, `destinationId?`, `destinationText?`, `startCity?`, `travelStartDate?`, `travelEndDate?`, `days?`
    - chosen hotels/vehicles (planned nested arrays):
      - hotel item: `hotelId`, `roomTypeId?`, `rooms?`
      - vehicle item: `vehicleId`, `vehicles?`
  - `201` response (planned):
    - `data: { leadId: string; requestType: 'trip' | 'hotel' | 'transport' }`
    - (for idempotent retry) same response body as first successful request.
    - no quotation fields in M1-04 (quick quotes are M1-05).
  - Error responses: `400`, `409`, `429` in standard error shape.

- Method/path: `POST /api/v1/public/contact`
  - Auth: public.
  - Throttle (decision): `5` requests per hour per IP on this route.
  - Request body (planned):
    - spam controls: `turnstileToken: string`, `website?: string` (honeypot, must be empty)
    - lead basics: `name`, `countryCode`, `phoneNumber`, optional `email`, `city`, `preferredContact`, `message` (saved as `notes`)
  - `201` response (planned):
    - `data: { leadId: string; requestType: 'general' }`
  - Error responses: `400`, `429` in standard error shape.

- Swagger/OpenAPI:
  - Tags: `Public Leads`.
  - Operation names: `createPublicQuoteRequest`, `createPublicContactLead`.
  - Enums documented for form generation: `preferredContact`, `requestType`, trip category.

## Data and transaction behavior

- Planned migration name: `m1_04_quote_request_and_contact`.
- Planned tables/enums added for this slice:
  - `lead` (core public form data, `submission_key` unique when present).
  - `lead_item` (chosen hotels/vehicles from quote request).
  - `lead_note` (system duplicate note on existing lead).
  - enums (planned): lead status, source, preferred contact, request type, item kind.
- Planned duplicate-check behavior:
  - duplicate check applies only to website quote requests (`requestType != general`) against open lead statuses (`new`, `contacted`, `quoted`, `negotiating`).
  - matching keys follow M1 rule set (phone + request type + per-type identity + start date rule).
- Planned transaction boundary for `POST /public/quote-requests`:
  1. normalize phone and request duplicate keys
  2. acquire per-phone transaction lock
  3. idempotency check by `submission_key`
  4. duplicate open-lead check
  5. on duplicate: append one system note to existing open lead and return `409`
  6. on non-duplicate: create one lead + related `lead_item` rows and return `201`
- Planned indexes/constraints:
  - unique `lead.submission_key` (nullable).
  - index on `lead (phone, status)` for duplicate lookup.
  - index on `lead.request_type`, `lead.travel_start_date`, `lead.source` for duplicate filtering.
  - FK indexes on `lead_item.lead_id`, `lead_item.hotel_id`, `lead_item.vehicle_id`, `lead_note.lead_id`.
- Date rules:
  - "past" validation uses `Asia/Karachi` calendar day.
  - when both dates are present, `days` is calculated server-side (hotel requests count nights).
- Soft-delete and publication rule:
  - chosen hotel/vehicle rows must point to published and non-archived public content.

## Authorization behavior

- Both endpoints are public (no login required, no `@Roles`).
- In M1-04, leads are saved with `userId = null`; authenticated linkage is explicitly deferred to M2 auth alignment.
- No `/me` ownership checks in this slice.

## Error behavior

- `400` for invalid DTO shape, invalid per-request-type combinations, invalid date combinations, invalid Turnstile token, or honeypot filled.
- `409` for duplicate open website quote requests only (on this endpoint, `409` means duplicate request).
- `429` when stricter per-route throttling is exceeded.
- `401` and `403` are not expected because endpoints are public.
- `404` is not expected: unknown/unpublished referenced items are treated as invalid input (`400`) to avoid content probing.
- Error body shape is always `{ statusCode, message, errors }`; duplicate response never leaks the previous lead id or details.

## Observability behavior

- Request logging continues through shared global setup with request id, method, path, status, and latency.
- Logs must never include raw phone numbers, email addresses, or Turnstile tokens.
- Duplicate detection writes one system `lead_note` to the existing lead timeline.
- Turnstile verification failures should log only safe diagnostic details (for example reason codes), never token values.
- No audit log entry is needed in this slice because the actions are public form submissions, not staff-sensitive actions.

## Open questions

None. All initial open questions were resolved on November 6th, 2026 and recorded in `docs/specs/M1/m1-04-quote-request-and-contact.notes.md`.

## Dependencies

- Depends on M1-01, M1-02 and M1-03 public content tables/endpoints for validating selected published items.
- Unblocks M1 website quote/contact form wiring and, after that, M1-05 quick quotes.

## Assumptions

- No new dependencies are required (Turnstile verification can be done with built-in Node fetch and config values).
- `submission_key` is required for quote requests and optional/absent for contact messages.
- `adults` is required and must be at least `1`; `children` defaults to `0` when omitted.
- Duplicate text comparison for `destinationText` ignores case and extra spaces.
- Quick quotation creation is intentionally out of scope for this slice and will be implemented in M1-05.

## Test evidence

RED (before production code):

- Unit: `npx vitest run src/common/phone/phone.logic.spec.ts src/common/format/format-date.logic.spec.ts src/common/turnstile/turnstile.logic.spec.ts src/public/leads/public-leads.logic.spec.ts src/config/config.logic.spec.ts`
  - 4 new suites failed with `Cannot find module './...logic.js'`.
  - The config test failed because `TURNSTILE_SECRET_KEY` was not parsed yet.
- HTTP: `npm run test:e2e -- test/public-lead-capture.e2e-spec.ts`
  - Failed at import with `Cannot find module './../src/common/turnstile/turnstile.service.js'`, so 0 tests ran.
- Proxy throttle fix: `AC-9 throttles per visitor IP behind the Render proxy` failed with `expected 400 "Bad Request", got 429 "Too Many Requests"` for the second visitor IP before `trust proxy` was set.

GREEN:

- Unit: 64 tests passed across the 5 focused files (46 new; 1 new config test).
- HTTP: 26 tests passed in `test/public-lead-capture.e2e-spec.ts` (including the proxy-IP throttle test after the fix).
- Full suite: `npm test` → 136 unit tests and 111 HTTP tests passed.
- `npm run lint`, `npm run typecheck` and `npm run format:check` passed.
- `npm run openapi:export` regenerated `openapi.json` with both new paths.

| AC    | Level       | File                                           | Test name / check                                                                   |
| ----- | ----------- | ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| AC-1  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-1 creates exactly one website lead from a trip quote request`                   |
| AC-2  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-2 creates a general website lead from the contact form`                         |
| AC-3  | Unit (pure) | `src/public/leads/public-leads.logic.spec.ts`  | `validateLeadRequestRules` suite (trip, hotel and transport combinations)           |
| AC-3  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-3 rejects invalid per-request-type combinations`                                |
| AC-4  | Unit (pure) | `src/public/leads/public-leads.logic.spec.ts`  | `validateLeadDates` suite (past, backwards, hotel nights, missing start)            |
| AC-4  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-4 rejects a past start date and an end date before the start`                   |
| AC-4  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-4 and AC-5 count hotel nights and save the chosen room`                         |
| AC-5  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-5 saves optional hotel and vehicle choices on a trip request`                   |
| AC-5  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-5 saves a transport request with vehicle counts`                                |
| AC-5  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-5 rejects unpublished and archived chosen items`                                |
| AC-5  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-5 hides a hotel whose destination is unpublished`                               |
| AC-5  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-5 rejects an unpublished trip reference`                                        |
| AC-6  | Unit (pure) | `src/common/phone/phone.logic.spec.ts`         | `normalizePhone` suite (6 cases)                                                    |
| AC-6  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-6 normalizes the phone before the duplicate check`                              |
| AC-7  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-7 refuses a duplicate trip request and writes one system note`                  |
| AC-7  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-7 matches a trip destination by text ignoring case and extra spaces`            |
| AC-7  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-7 matches a hotel request by a common hotel and check-in date`                  |
| AC-7  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-7 matches a transport request by a common vehicle and start date`               |
| AC-7  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-7 lets a won lead through and does not block a new request`                     |
| AC-7  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-7 does not duplicate-check contact messages`                                    |
| AC-8  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-8 returns the first response for a retried submission_key`                      |
| AC-9  | Unit (pure) | `src/common/turnstile/turnstile.logic.spec.ts` | `buildTurnstileRequestBody`, `parseTurnstileResponse`, `shouldSkipTurnstile` suites |
| AC-9  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-9 rejects a failed Turnstile token with the standard 400 shape`                 |
| AC-9  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-9 rejects a filled honeypot`                                                    |
| AC-9  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-9 throttles the quote form after five requests per hour`                        |
| AC-9  | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-9 throttles per visitor IP behind the Render proxy`                             |
| AC-10 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-10 creates at most one lead when identical requests race`                       |
| AC-11 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `AC-11 documents both endpoints and the form enums in OpenAPI`                      |
| OBS   | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `keeps the request id, helmet headers and the five-per-hour limit header`           |
| OBS   | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`         | `never writes the phone number or email into the request log`                       |

Notes:

- The OpenAPI export caught a missing `AppConfigModule` import that the lazy test override had hidden; `PublicLeadsModule` now imports it so the real `TurnstileVerifier` resolves during export.
- `configureApp` sets Express `trust proxy` to `1`, because Render terminates TLS at its proxy. Without it, all visitors share one throttle bucket and one Turnstile IP. The proxy-IP test failed before the fix and passes after.
- The quote DTO restricts `requestType` to `trip`, `hotel` and `transport` with `@IsIn`, so `general` is rejected at validation and does not appear in the generated client enum.
- No `it.skip` and no `.only` were added.
