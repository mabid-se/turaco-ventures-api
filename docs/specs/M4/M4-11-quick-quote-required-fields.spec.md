# M4-11 Quick quote required fields

Status: implemented
Repo: api
Related spec: API `M1-04-quote-request-and-contact` (the form's field rules), `M4-10-drop-quotation-level` (built on the same branch); web `M4-09-m4-mockups` Q10, web `M4-07-quick-quote-review` (goes with this slice)
Drafted: December 7th, 2026
Approved: December 7th, 2026 (owner)
Implemented: December 7th, 2026 (merged in PR #82)
Notes: `docs/specs/M4/m4-11-quick-quote-required-fields.notes.md` (owner Q&A)
Decisions: Q1 A (owner, December 7th, 2026): city is required for trip, hotel and transport requests. Q3 A: release order below
Tests: first (HTTP e2e), see Test evidence

## Goal

The website quote form (the guest's quick quote) must say which city the guest is in and how they want to be contacted (WhatsApp or call). Email stays optional.

## Non-goals

- No change to the contact form (`POST /public/contact`): `city` and `preferredContact` stay optional there.
- No change to staff lead forms (`POST` and `PATCH /admin/leads`) or to `/me` profile fields.
- No migration: the lead columns stay as they are, and older leads keep an empty city.

## Acceptance criteria

AC-1 City is required
Given a quote request of any type (`trip`, `hotel` or `transport`) with no `city`
When it is sent to `POST /public/quote-requests`
Then the answer is `400` with a `city` field error, and no lead is saved.

AC-2 A blank city is refused
Given a quote request whose `city` is only spaces
When it is sent
Then the answer is `400` with a `city` field error, as AC-1.

AC-3 Preferred contact is required
Given a quote request with no `preferredContact`, or a value other than `whatsapp` or `call`
When it is sent
Then the answer is `400` with a `preferredContact` field error, and no lead is saved.

AC-4 A full request is saved
Given a valid quote request with `city: "  Lahore "` and `preferredContact: "call"`
When it is sent
Then the answer is `201` and the lead is saved with city `Lahore` and preferred contact `call`.

AC-5 Email stays optional
Given a valid quote request with a city, a preferred contact and no email
When it is sent
Then the answer is `201`.

AC-6 Contact form unchanged
Given a contact message with no `city` and no `preferredContact`
When it is sent to `POST /public/contact`
Then the answer is `201` as before, and the lead's preferred contact is `whatsapp`.

AC-7 OpenAPI
Given the exported `openapi.json`
When `CreateQuoteRequestDto` is read
Then `city` and `preferredContact` are in its `required` list; `email` is not.

## Affected modules

- `src/public/leads/`: the quote request body (`create-quote-request.dto.ts`) and the service line that defaulted the contact to WhatsApp.
- Tests that send a quote request (shared body helpers) get a city and a contact.
- `openapi.json`.

## API contract

| Method and path                      | Request change                                                                                       | Responses                           |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `POST /api/v1/public/quote-requests` | `city` required (1 to 120 characters, not blank); `preferredContact` required (`whatsapp` or `call`) | `201`, `400`, `409`, `429` as today |

## Data and transaction behavior

- No migration. The lead's `city` column stays optional, so older leads with no city read as `null`.
- The city is trimmed before saving (as today). No new transaction.

## Authorization behavior

Unchanged: the route stays public, throttled (five per hour) and protected by Turnstile and the honeypot.

## Error behavior

- Missing or bad `city` or `preferredContact`: the standard `400` "Validation failed" shape with one entry per field (AC-1 to AC-3).
- Validation runs before the duplicate check and before the `submissionKey` lookup, as for every other field.

## Observability behavior

Unchanged. The request log never contains the city, phone or email.

## Migration and rollout notes

- Merge the API, then the web's `M4-07-quick-quote-review` right after (Q3 A). In between, website quote requests without both fields get `400`.
- Changed December 7th, 2026 (web `M4-07` Q1 A): web M4-07 now waits for `M4-13-quick-quote-rules`. Until it ships, the live web forms that leave out `city` (the M1-05 hotel and vehicle dialog always does) get `400`.

## Test evidence

| AC   | Level | File                                   | Test                                                      |
| ---- | ----- | -------------------------------------- | --------------------------------------------------------- |
| AC-1 | HTTP  | `test/public-lead-capture.e2e-spec.ts` | AC-1 M4-11 refuses a quote request with no city           |
| AC-2 | HTTP  | `test/public-lead-capture.e2e-spec.ts` | AC-2 M4-11 refuses a blank city                           |
| AC-3 | HTTP  | `test/public-lead-capture.e2e-spec.ts` | AC-3 M4-11 refuses a missing or unknown preferred contact |
| AC-4 | HTTP  | `test/public-lead-capture.e2e-spec.ts` | AC-4 M4-11 saves the trimmed city and the contact         |
| AC-5 | HTTP  | `test/public-lead-capture.e2e-spec.ts` | AC-5 M4-11 accepts a request with no email                |
| AC-6 | HTTP  | `test/public-lead-capture.e2e-spec.ts` | AC-6 M4-11 contact form still needs neither field         |
| AC-7 | HTTP  | `test/public-lead-capture.e2e-spec.ts` | AC-7 M4-11 OpenAPI marks city and contact required        |

Red (December 7th, 2026, `-t "M4-11"`): 4 failed, 3 passed. A request with no city, a blank city or no contact answered `201`; OpenAPI did not list them as required. AC-4 to AC-6 passed at once: they guard behavior that already worked.

The three quote-request files: 67 of 67.

Green (December 7th, 2026, full local run): unit 1085 of 1085 (82 files), HTTP 637 of 637 (65 files). Lint, format check and typecheck clean; `openapi.json` exported.

## Implementation notes

- A blank city is refused by a "must not be blank" rule on the body; the saved city is trimmed.
- The shared quote bodies in three HTTP test files now send a city and a contact.
