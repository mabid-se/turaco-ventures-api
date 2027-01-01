# M5-04 Booking requests (customer)

Status: implemented
Repo: api
Related spec: API `M5-05-booking-requests-admin`; web M5 customer account
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Implemented: December 3rd, 2026
Notes: `docs/specs/M5/m5-04-booking-requests-customer.notes.md` (owner Q&A)

## Goal

A signed-in customer asks to book one trip, hotel or vehicle, sees their requests and their status, and cancels one while it is still pending.

## Non-goals

- No payment, price or quotation from the customer side; staff confirm and link a quotation (M5-05).
- No email or in-app notification (after launch, owner November 9th, 2026).
- No editing a request; the customer cancels and sends a new one.

## Acceptance criteria

AC-1 Create a request
Given a signed-in customer and a published trip
When they send `tripId`, `travelStartDate`, `people` and optional `travelEndDate` and `notes`
Then the answer is `201` with the request, `status: pending`, and their user id saved from the session.

AC-2 Exactly one item
Given a body with none, or two, of `tripId`, `hotelId`, `vehicleId`
When it is sent
Then the answer is `400` `Choose one trip, hotel or vehicle`.

AC-3 Item must be public
Given an unpublished, archived or unknown trip, hotel or vehicle
When it is sent
Then the answer is `404` `Trip not found` (or hotel, vehicle), and nothing is saved.

AC-4 Valid dates and people
Given a start date before today (Pakistan date), an end date before the start, or `people` outside 1 to 50
When it is sent
Then the answer is `400` with the field errors.

AC-5 No double request
Given a pending request for the same item and start date
When the customer sends it again
Then the answer is `409` and nothing new is saved.

AC-6 Own list and detail
Given customers Ayesha and Bilal with requests
When Ayesha lists or opens requests
Then she sees only hers, newest first; Bilal's id answers `404`.

AC-7 Cancel while pending
Given her pending request
When she cancels it
Then it becomes `cancelled` with `cancelledAt`; a confirmed or cancelled one answers `409`.

AC-8 Daily limit
Given a customer who sent 10 requests in the last 24 hours
When they send another
Then the answer is `429`.

## Affected modules

- New `src/booking-requests/` module: customer controller, service, DTOs, a pure rules file.
- `src/auth/permissions.ts`: new `booking-requests:update:own` (customer) for the cancel route.
- Prisma: new `BookingRequest` model and `booking_request_status` enum.

## API contract

| Method and path (operation)                                               | Request                      | Responses                                       |
| ------------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------- |
| `POST /api/v1/me/booking-requests` (`createMyBookingRequest`)             | body (AC-1)                  | `201`, `400`, `401`, `403`, `404`, `409`, `429` |
| `GET /api/v1/me/booking-requests` (`listMyBookingRequests`)               | `status`, `page`, `pageSize` | `200` `{ data, meta }`, `401`, `403`            |
| `GET /api/v1/me/booking-requests/:id` (`getMyBookingRequest`)             | none                         | `200`, `400`, `401`, `403`, `404`               |
| `PATCH /api/v1/me/booking-requests/:id/cancel` (`cancelMyBookingRequest`) | none                         | `200`, `400`, `401`, `403`, `404`, `409`        |

Request shape: `id`, `status`, `kind` (`trip`, `hotel`, `vehicle`), `item` (`id`, `slug`, `name`, `coverImageUrl`), `travelStartDate`, `travelEndDate`, `people`, `notes`, `cancelReason` (staff reason, M5-05), `quotation` (`id`, `number`, or `null`; hidden while a draft), `createdAt`, `cancelledAt`.

## Data and transaction behavior

- New table `booking_request`: user, one of trip, hotel or vehicle, dates (`YYYY-MM-DD`), people, notes (up to 1,000 characters), status, quotation (nullable), cancel reason and time, last staff editor (`updated_by_id`, for M5-05), timestamps, `deleted_at`.
- The database refuses a row with not exactly one item.
- Migration `m5_04_booking_requests`: one new enum and one new empty table; no data change.
- Cancel changes `pending` only, in one conditional update, so a staff confirm at the same moment wins or loses cleanly.

## Authorization behavior

| Role           | `/me/booking-requests` (`booking-requests:*:own`) |
| -------------- | ------------------------------------------------- |
| `customer`     | own requests only                                 |
| any staff role | `403` (staff use M5-05)                           |
| guest          | `401`                                             |

## Error behavior

| Case                                    | Status | Message                                        |
| --------------------------------------- | ------ | ---------------------------------------------- |
| Bad body or `id`                        | `400`  | the standard validation message (AC-2, AC-4)   |
| Item or request not found or not theirs | `404`  | `Trip not found` / `Booking request not found` |
| Same pending request                    | `409`  | `You already have a pending request for this`  |
| Cancel when not pending                 | `409`  | `Only pending requests can be cancelled`       |
| Over the daily limit                    | `429`  | the standard throttle message                  |

## Observability behavior

Create and cancel log the request id and user id at `log` level; notes and contact details are never logged.

## Implementation notes

- Migration `20261203210000_m5_04_booking_requests`: one enum, one empty table, and a database check for exactly one item. Made with `prisma migrate diff`; applied to the test database only.
- `item.slug` is `null` for hotels and vehicles (they have no slug).
- The daily limit and the duplicate check run under a per-customer lock, so parallel posts cannot slip past them.
- The list also takes an optional `status` filter.

## Test evidence

Red (tests before the code): unit 1 file failed (logic module missing); HTTP 10 failed: the routes answered `404`.

Green (after the code): full run, unit 65 files, 923 tests; HTTP 54 files, 535 of 535. Lint, format check and typecheck clean; `openapi:export` only adds paths and schemas (none changed).

| AC    | Level | File                                                  | Test name                                |
| ----- | ----- | ----------------------------------------------------- | ---------------------------------------- |
| AC-1  | e2e   | `test/me-booking-requests.e2e-spec.ts`                | `creates a pending request for a trip`   |
| AC-2  | unit  | `src/booking-requests/booking-requests.logic.spec.ts` | `exactly one item`                       |
| AC-3  | e2e   | `test/me-booking-requests.e2e-spec.ts`                | `unpublished or unknown item 404`        |
| AC-4  | unit  | `src/booking-requests/booking-requests.logic.spec.ts` | `dates and people rules`                 |
| AC-5  | e2e   | `test/me-booking-requests.e2e-spec.ts`                | `same pending request 409`               |
| AC-6  | e2e   | `test/me-booking-requests.e2e-spec.ts`                | `two customers never see each other's`   |
| AC-7  | e2e   | `test/me-booking-requests.e2e-spec.ts`                | `cancels pending only`                   |
| AC-8  | e2e   | `test/me-booking-requests.e2e-spec.ts`                | `eleventh request in a day 429`          |
| roles | e2e   | `test/me-booking-requests.e2e-spec.ts`                | `customer allowed, staff 403, guest 401` |
