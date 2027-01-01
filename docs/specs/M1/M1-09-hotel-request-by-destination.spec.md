# M1-09 Hotel request by destination

Status: implemented
Implemented: November 14th, 2026
Repo: api
Related spec: web `M1-06-request-quote-form` (Decision Q1: "Let us choose a hotel"); changes API `M1-04-quote-request-and-contact`, `M1-05-quote-request-response-and-add-ons-note` and `M1-08-public-listing-and-quote-parity` (hotel request rules only)
Drafted: November 14th, 2026 (Prompt A). Answers to Q1 to Q3 recorded November 14th, 2026; approved November 14th, 2026.
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Let a visitor send a hotel quote request that names a destination instead of a listed hotel ("Let us choose a hotel"), including destinations with no listed hotels such as Fairy Meadows. `POST /api/v1/public/quote-requests` accepts `requestType: "hotel"` with `destinationId` (or `destinationText`), a top-level `rooms` count, check-in and check-out, and saves it as a normal lead that staff can pick a hotel for. A request that names a listed hotel keeps today's rules.

## Non-goals

- No change to trip, transport or contact requests, and no change to a hotel request that names a listed hotel (same rules, same duplicate check, same messages).
- No check that a named hotel belongs to the destination that is also sent (Decision Q3).
- No migration and no new table or column.
- No new endpoint, no change to the `201` response shape, and no change to the admin lead endpoints (they already show a hotel line with `hotel: null`).
- No quotation work (M4). Staff choose the hotel later.

## Acceptance criteria

- AC-1 Given a published destination with or without listed hotels, when a hotel request sends `destinationId`, `rooms: 2`, a check-in and a check-out and no `hotels`, then the response is `201` with `{ leadId, requestType: "hotel" }`, the lead stores `destinationId`, the dates and `days` (nights), and one `lead_item` row is saved with `kind: hotel`, `hotelId: null`, `roomTypeId: null`, `rooms: 2`.
- AC-2 Given a hotel request with `destinationText` (for example `"  fairy   meadows "`) instead of `destinationId`, when it is sent with `rooms`, check-in and check-out, then it is `201` and the lead stores the text trimmed with single spaces (`"fairy meadows"`), as trip requests do today.
- AC-3 Given a hotel request with no `hotels`, no `destinationId` and no `destinationText`, then it is `400` with a field error on `destinationId`: "Choose a destination or a hotel". The old "Choose at least one hotel" message is no longer returned.
- AC-4 Given a hotel request with a destination and no `hotels`, when `rooms` is missing, then it is `400` on `rooms`: "At least one room is required". `rooms: 0`, a negative number or a decimal is `400` on `rooms` from the DTO (`rooms must not be less than 1` / `rooms must be an integer number`).
- AC-5 Given a hotel request that sends both `hotels` and a top-level `rooms`, then it is `400` on `rooms`: "Send the rooms with each chosen hotel". Given a trip or transport request with a top-level `rooms`, then it is `400` on `rooms`: "Rooms are only for a hotel request". Nothing is saved.
- AC-6 Given a hotel request whose `destinationId` is unknown, unpublished or archived, then it is `400` on `destinationId`: "Destination is not available" (the existing message).
- AC-7 Given a hotel request that names a listed hotel (with or without `destinationId`), then the M1-04 and M1-08 rules are unchanged: `hotels.<n>.rooms` is required, a `roomTypeId` must belong to its hotel, check-in and check-out are required, vehicles are refused, and the duplicate check compares a hotel in common and the check-in date.
- AC-8 Given an open website hotel lead with no named hotel (`new`, `in_discussion`, `quoted` or `postponed`), when the same phone sends another hotel request with no named hotel, the same check-in date and the same destination (the same `destinationId`, or, without one, the same `destinationText` ignoring case and extra spaces), then it is `409` "This request is already with our team", nothing is saved, and the open lead gets the system note "The customer sent the same request again on <date>". A different check-in date, a different destination, a closed lead (for example `confirmed`), or an open lead that names a hotel does not block. A request that names a hotel is not blocked by an open lead without one.
- AC-9 Given a successful hotel request with no named hotel, then the `201` body has no `addOnNote` (the rooms line counts as the hotel). A retry with the same `submissionKey` returns the first `201` body and creates nothing new.
- AC-10 Given `npm run openapi:export`, then `CreateQuoteRequestDto` in `openapi.json` has the new optional integer `rooms` (minimum 1) and nothing else in the document changes.

## Affected modules

- `src/public/leads/dto/create-quote-request.dto.ts`: new optional `rooms` (`@IsOptional() @IsInt() @Min(1)`, Swagger description "Rooms for a hotel request that names no hotel ("Let us choose a hotel"). Send rooms inside `hotels[]` when a hotel is chosen."). `QuoteHotelItemDto` is unchanged, so `hotelId` stays required in the generated client.
- `src/public/leads/public-leads.logic.ts`: `LeadRulesInput` gains `rooms`; `validateHotelRules` accepts "destination + rooms" or "at least one hotel"; the trip and transport rules refuse `rooms`. Unit tested first in `public-leads.logic.spec.ts`. If the file passes 250 lines, the hotel rules move to a new pure `hotel-request.logic.ts` with its own spec.
- `src/public/leads/public-leads.service.ts`: passes `rooms` to the rules, saves the hotel line without a hotel, and builds the add-on note from the saved items. The file is near the 300-line limit, so the item building moves into the logic file (pure) if needed.
- `src/public/leads/lead-duplicates.service.ts`: the hotel key for a request without a named hotel (AC-8).
- `test/public-hotel-by-destination.e2e-spec.ts` (new; `test/public-lead-capture.e2e-spec.ts` is already about 840 lines). The existing unit test that expects "Choose at least one hotel" changes to the AC-3 message.
- `openapi.json` (export).
- Prisma models: `Lead`, `LeadItem`, `LeadNote` (written as today). No migration: `lead_item.hotel_id` is already nullable.

## API contract

`POST /api/v1/public/quote-requests` (operationId `createPublicQuoteRequest`, public, throttled, Turnstile). The body gains one optional field:

| Field   | Type            | Rule                                                                    |
| ------- | --------------- | ----------------------------------------------------------------------- |
| `rooms` | integer, `>= 1` | Only for `requestType: "hotel"` with no `hotels`; required in that case |

A hotel request is valid with either:

- **A listed hotel** (unchanged): `hotels: [{ hotelId, roomTypeId?, rooms }]`, `travelStartDate`, `travelEndDate`; `destinationId` or `destinationText` may also be sent and are stored.
- **Let us choose a hotel** (new): `destinationId` or `destinationText`, `rooms`, `travelStartDate`, `travelEndDate`, no `hotels`.

Example (new shape):

```json
{
  "requestType": "hotel",
  "destinationId": "5c1a2b3d-4e5f-6a7b-8c9d-0e1f2a3b4c5d",
  "rooms": 2,
  "travelStartDate": "2026-12-20",
  "travelEndDate": "2026-12-23",
  "adults": 4,
  "children": 1,
  "name": "Ayesha Khan",
  "countryCode": "+92",
  "phoneNumber": "0300 1234567",
  "turnstileToken": "<token>",
  "submissionKey": "3f2a1b4c-5d6e-4f7a-8b9c-0d1e2f3a4b5c"
}
```

Response `201` unchanged: `{ "data": { "leadId": "<uuid>", "requestType": "hotel" } }` (no price, no `addOnNote` for any hotel request; in practice `addOnNote` only appears on a trip request with no hotel and no vehicle). Status codes unchanged: `201`, `400`, `409`, `429`. `openapi.json` changes only by the `rooms` property (AC-10); the web regenerates its client with `npm run generate:type`.

## Data and transaction behavior

- The lead row is saved as today (`requestType: hotel`, `destinationId` or normalized `destinationText`, dates, `days` = nights, `source: website`, `status: new`).
- The room count is stored as one `lead_item` row with `kind: hotel` and no hotel (`hotelId` and `roomTypeId` null). A `lead_item` is one line of "what the customer asked for". Keeping the rooms there, rather than in a new `lead.rooms` column, means no migration, and staff and M4 read every hotel line in one place.
- The existing transaction is reused unchanged: per-phone advisory lock (a database lock keyed on the phone number, so two identical requests sent at the same moment run one after the other), then the `submissionKey` lookup, then the duplicate check, then the lead and its items are inserted together.
- Duplicate key for a hotel request with no named hotel: same phone, `requestType: hotel`, `source: website`, open status, not soft deleted, same `travelStartDate`, no `lead_item` with a hotel (`kind: hotel` and `hotelId` not null), and the same destination (`destinationId`, else `destinationText` case-insensitive, with `destinationId` null). The text is already normalized before the comparison.
- No soft delete, sequence number or money is involved.

## Authorization behavior

Public, as today: no login needed, Turnstile token and honeypot checked first, throttled per IP. If the visitor is signed in, the lead is linked to their `userId` from the session (never from the body). No staff role is involved; `src/auth/permissions.ts` does not change.

## Error behavior

All errors use the single error shape `{ statusCode, message, errors }`; `400` has `message: "Validation failed"` and field errors.

| Status | Field             | Message                                 | When                                                                |
| ------ | ----------------- | --------------------------------------- | ------------------------------------------------------------------- |
| 400    | `destinationId`   | `Choose a destination or a hotel`       | Hotel request with no `hotels` and no destination (AC-3)            |
| 400    | `rooms`           | `At least one room is required`         | Hotel request with a destination, no `hotels` and no `rooms` (AC-4) |
| 400    | `rooms`           | `rooms must not be less than 1` (DTO)   | `rooms` below 1 or not an integer (AC-4)                            |
| 400    | `rooms`           | `Send the rooms with each chosen hotel` | Hotel request with `hotels` and a top-level `rooms` (AC-5)          |
| 400    | `rooms`           | `Rooms are only for a hotel request`    | Trip or transport request with `rooms` (AC-5)                       |
| 400    | `destinationId`   | `Destination is not available`          | Unknown, unpublished or archived destination (AC-6, existing)       |
| 400    | `travelStartDate` | `Check-in date is required` (existing)  | No check-in                                                         |
| 400    | `travelEndDate`   | `Check-out date is required` (existing) | No check-out                                                        |
| 409    | none              | `This request is already with our team` | AC-8 duplicate                                                      |
| 429    | none              | Throttler message (existing)            | Too many requests from one IP                                       |

## Observability behavior

No new log lines. The request log line (method, path, status, request id) is unchanged; it never contains the name, phone, email or notes. The duplicate system note on the open lead is the only audit trail, as in M1-04.

## Assumptions

- `destinationText` "Not sure yet" (sent by the web when the place is blank) is a valid destination text, as for trips.
- `rooms` has no upper limit, matching `hotels[].rooms` today.
- A hotel request without a named hotel may send `destinationId` and `destinationText` together; both are stored and `destinationId` is used for the duplicate check (as for trips).

## Open questions

None. Q1 to Q3 are answered (Decisions below).

## Decisions

Owner, November 14th, 2026 (in chat: "keep suggestions"). The web spec `M1-06-request-quote-form` records the same three decisions.

- Q1 Room count: a top-level optional `rooms`, used only by a hotel request that names no hotel, saved as a `lead_item` hotel line without a hotel; no migration. `hotels[].hotelId` stays required, so the web's generated type does not change for listed hotels or trip add-ons.
- Q2 Duplicate rule: a "Let us choose a hotel" request only matches an open "Let us choose a hotel" lead with the same phone, destination (or its text) and check-in date (AC-8). It does not match, and is not matched by, an open lead that named a hotel.
- Q3 No check that a named hotel is in the destination sent with it; a request that names a listed hotel keeps today's rules (AC-7). The web form clears a hotel of another destination.

## Test evidence

Red first (November 14th, 2026), then green.

- Unit, before the logic change: `5 failed | 23 passed` in `public-leads.logic.spec.ts`; each new test failed on the old `Choose at least one hotel` answer or on the missing `rooms` rule.
- HTTP, before the DTO, service and duplicate changes: `9 failed | 5 passed` in `public-hotel-by-destination.e2e-spec.ts`; the destination-only requests were accepted without a room count and without a hotel line, the duplicate rule did not match, `addOnNote` was wrongly present and `rooms` was missing from OpenAPI.

| AC    | Level      | File                                                                 | Test name                                                                                                                                             | Result |
| ----- | ---------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| AC-1  | Unit       | `src/public/leads/public-leads.logic.spec.ts`                        | `accepts a hotel request with a destination and rooms and no hotel`                                                                                   | Pass   |
| AC-1  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-1 saves a hotel request for a destination with no listed hotels as one hotel line without a hotel`                                                | Pass   |
| AC-2  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-2 saves a hotel request with destination text normalized`                                                                                         | Pass   |
| AC-3  | Unit       | `src/public/leads/public-leads.logic.spec.ts`                        | `asks for a destination or a hotel when a hotel request has neither`                                                                                  | Pass   |
| AC-3  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-3 refuses a hotel request with no hotel and no destination`                                                                                       | Pass   |
| AC-4  | Unit       | `src/public/leads/public-leads.logic.spec.ts`                        | `requires rooms when a hotel request names no hotel`                                                                                                  | Pass   |
| AC-4  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-4 refuses missing, zero and decimal rooms`                                                                                                        | Pass   |
| AC-5  | Unit       | `src/public/leads/public-leads.logic.spec.ts`                        | `refuses top-level rooms with hotels`, `refuses rooms on trip and transport requests`                                                                 | Pass   |
| AC-5  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-5 refuses top-level rooms with hotels and on trip and transport requests`                                                                         | Pass   |
| AC-6  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-6 refuses an unpublished or archived destination`                                                                                                 | Pass   |
| AC-7  | Unit + e2e | `public-leads.logic.spec.ts`, `test/public-lead-capture.e2e-spec.ts` | existing hotel tests stay green unchanged                                                                                                             | Pass   |
| AC-8  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-8 returns 409 and adds a note for the same destination and check-in`, `AC-8 matches destination text ignoring case and extra spaces`              | Pass   |
| AC-8  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-8 does not block a different check-in or a different destination`, `AC-8 does not block when the open lead is closed`                             | Pass   |
| AC-8  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-8 a named-hotel lead does not block a request without a hotel`, `AC-8 a request without a hotel does not block a named-hotel lead`                | Pass   |
| AC-9  | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`                       | `AC-9 returns no add-on note and the first response for a retried submission key`                                                                     | Pass   |
| AC-10 | HTTP (e2e) | `test/public-hotel-by-destination.e2e-spec.ts`, `openapi.json`       | `AC-10 documents the new rooms field on CreateQuoteRequestDto`; `npm run openapi:export` adds only the optional `rooms` property (integer, minimum 1) | Pass   |

Full gates after the change: `npm run lint`, `npm run format:check` and `npm run typecheck` clean; unit tests 518 passing; `public-hotel-by-destination.e2e-spec.ts` 14 of 14 and the updated `public-lead-capture.e2e-spec.ts` 33 of 33.
