# M4-13 Quick quote rules

Status: implemented
Repo: api
Related spec: API `M1-04-quote-request-and-contact` (today's rules), `M4-11-quick-quote-required-fields` (city and contact); web `M4-07-quick-quote-review` Q1 A (built after this slice)
Drafted: December 7th, 2026
Approved: December 7th, 2026 (owner)
Implemented: December 7th, 2026 (branch `M4-12-13-AdminsContent-QuickQuoteRules`, with M4-12)
Notes: `docs/specs/M4/m4-13-quick-quote-rules.notes.md`
Decisions (owner, December 7th, 2026): Q1 A: a trip request's date stays optional; the API never fills in a date the guest did not give.
Tests: first (unit and HTTP e2e), see Test evidence

## Goal

`POST /public/quote-requests` accepts the short four-step website quick quote. A guest may be "not sure" which trip, hotel or vehicle, and may leave out trip days, rooms and the vehicle count.

## Non-goals

- City and preferred contact stay required (M4-11). Email stays optional.
- Dates keep today's rules: a trip's date is optional (Q1 A); a hotel needs check-in and check-out; transport needs a pick-up date and days or an end date.
- No change to the contact form, staff lead forms or the lead responses.
- No migration: the lead columns and item counts are already optional.
- The live M1-05 hotel and vehicle dialog still sends no city; web M4-07 replaces it.

## Acceptance criteria

AC-1 Trip, not sure
Given a trip request with no trip, destination or destination text, no days and no dates (Q1 A)
When it is sent
Then the answer is `201` and the lead is saved with no trip, no destination and an empty date.

AC-2 Trip with no days
Given a trip request with a trip and a start date, but no days and no end date
When it is sent
Then the answer is `201`.

AC-3 Hotel, not sure
Given a hotel request with check-in and check-out, but no hotel, no destination and no rooms
When it is sent
Then the answer is `201` and the lead has no hotel line.

AC-4 Hotel with no rooms
Given a hotel request naming a hotel without `rooms`
When it is sent
Then the answer is `201` and the hotel line is saved with no room count.

AC-5 Transport, not sure
Given a transport request with a pick-up date and days, but no vehicles
When it is sent
Then the answer is `201` and the lead has no vehicle line.

AC-6 Transport with no vehicle count
Given a transport request naming a vehicle without `vehicles`
When it is sent
Then the answer is `201` and the vehicle line is saved with no count.

AC-7 Duplicates still caught
Given an open website lead from this phone that is "not sure" (AC-1, AC-3 or AC-5)
When the same kind of "not sure" request with the same start date is sent again
Then the answer is `409` and a note is added to the open lead, as today.

AC-8 Add-on note only on trips
Given a hotel or transport request that names nothing (AC-3, AC-5)
When it is saved
Then the answer has no `addOnNote` (today it would wrongly say the request "does not include hotels or vehicles").

AC-9 Today's requests still pass
Given any request that was valid before this slice
When it is sent
Then it is saved exactly as before.

## Affected modules

- `src/public/leads/`: the per-type rules (`public-leads.logic.ts`), the duplicate check for a transport request with no vehicle, and the add-on note.
- Tests: `src/public/leads/public-leads.logic.spec.ts`, `test/public-lead-capture.e2e-spec.ts`.
- `openapi.json`: only field descriptions change, if any.

## API contract

| Method and path                      | Request change                                                                                                                  | Responses                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `POST /api/v1/public/quote-requests` | These rules are dropped: trip or destination (trip), days (trip), hotel or destination (hotel), rooms, a vehicle, vehicle count | `201`, `400`, `409`, `429` as today |

"Not sure" means the field is left out; there is no new field. Rules that stay: a departure needs a trip; rooms only on a hotel request; top-level `rooms` only when no hotel is named; a sent count must be 1 or more.

## Data and transaction behavior

- No migration. A "not sure" lead has no trip, destination, hotel line or vehicle line.
- Duplicate check (same phone, type and start date, open website lead), as today. New: a transport request with no vehicle matches an open transport lead with no vehicle (today it never matches).
- Save, duplicate lookup and note run in the same transaction as today.

## Authorization behavior

Unchanged: public, throttled (five per hour), Turnstile and the honeypot.

## Error behavior

- The dropped rules no longer give `400` (API contract). Every other `400`, the `409` and the `429` stay as today.
- A trip with no date is never refused and never given a made-up date (Q1 A).

## Observability behavior

Unchanged. The request log never contains the city, phone or email.

## Test evidence

| AC   | Level      | File                                                            | Test                                            |
| ---- | ---------- | --------------------------------------------------------------- | ----------------------------------------------- |
| AC-1 | Unit, HTTP | `public-leads.logic.spec.ts`, `public-lead-capture.e2e-spec.ts` | AC-1 M4-13 saves a not-sure trip                |
| AC-2 | Unit       | `public-leads.logic.spec.ts`                                    | AC-2 M4-13 trip needs no days                   |
| AC-3 | Unit, HTTP | both                                                            | AC-3 M4-13 saves a not-sure hotel               |
| AC-4 | HTTP       | `public-lead-capture.e2e-spec.ts`                               | AC-4 M4-13 hotel line with no rooms             |
| AC-5 | Unit, HTTP | both                                                            | AC-5 M4-13 saves a not-sure transport request   |
| AC-6 | HTTP       | `public-lead-capture.e2e-spec.ts`                               | AC-6 M4-13 vehicle line with no count           |
| AC-7 | HTTP       | `public-lead-capture.e2e-spec.ts`                               | AC-7 M4-13 not-sure repeats answer 409          |
| AC-8 | Unit, HTTP | both                                                            | AC-8 M4-13 no add-on note on hotel or transport |
| AC-9 | HTTP       | existing quote-request tests                                    | unchanged and passing                           |

Two older tests changed because the spec changed: `public-hotel-by-destination` AC-3 and AC-4 (no hotel, no destination or no rooms now answer `201`). Three tests used an empty trip request as an always-invalid body; they now send `requestType: general`.

Red (December 7th, 2026): unit 9 failed (the old rules gave issues, the add-on note showed on a hotel or transport request); HTTP 10 failed in the two quote files, each `400` where `201` was expected.

Green (December 7th, 2026, full local run with M4-12): unit 1090 of 1090 (82 files), HTTP 652 of 652 (66 files). Lint, format check and typecheck clean; `openapi.json` exported, unchanged.

## Implementation notes

- `public-leads.logic.ts` drops the "which item", trip days, rooms and vehicle-count rules; a sent count must still be 1 or more.
- The duplicate check matches a transport request with no vehicle against an open transport lead with no vehicle.
- `buildAddOnNote` now takes the request type and returns nothing for hotel and transport requests.
