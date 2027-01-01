# M5-05 Booking requests (staff)

Status: implemented
Repo: api
Related spec: API `M5-04-booking-requests-customer`, `M2-13-leads-inbox-support` (filter style); web M5 admin booking requests
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Implemented: December 3rd, 2026
Notes: `docs/specs/M5/m5-05-booking-requests-admin.notes.md` (owner Q&A)

## Goal

Staff see every booking request as soon as it is sent, confirm or cancel it, and link the customer's quotation to it.

## Non-goals

- No creating a request on a customer's behalf (staff use a manual lead, M4-01).
- No trip run from a confirmed request (M6).
- No count on the dashboard (later, if the owner asks).

## Acceptance criteria

AC-1 New requests at once
Given a customer just sent a request
When staff call the list
Then it is the first row (newest first by default) with `status: pending`.

AC-2 Filters
Given requests of each status and kind
When staff filter by `status` and `kind` (several values, include or exclude, as M2-13) or search `q`
Then only matching rows come back; `q` matches the customer's name, email or phone.

AC-3 Row and detail
Given a request
When the list or detail is read
Then it has the M5-04 request shape plus `customer` (`id`, `name`, `email`, `phone`, `image`) and `updatedBy` (`id`, `name`, `image` or `null`).

AC-4 Confirm
Given a pending request
When staff send `status: confirmed`
Then it is confirmed; confirming a cancelled one answers `409`.

AC-5 Cancel with a reason
Given a pending or confirmed request
When staff send `status: cancelled` with `cancelReason` (5 to 300 characters)
Then it is cancelled and the customer sees the reason (M5-04); no reason answers `400`.

AC-6 Link a quotation
Given a quotation of the same customer
When staff send `quotationId`
Then it is linked; `null` unlinks it; a quotation of another customer answers `422`.

AC-7 Change log
Given any change
When it is saved
Then `updatedBy` and `updatedAt` show who changed it and when.

## Affected modules

- `src/booking-requests/`: admin controller and service, list filters.
- No permission change: `booking-requests:read` and `:update` exist.

## API contract

| Method and path (operation)                                         | Request                                                             | Responses                                       |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------- |
| `GET /api/v1/admin/booking-requests` (`listBookingRequests`)        | `status`, `statusMode`, `kind`, `kindMode`, `q`, `page`, `pageSize` | `200` `{ data, meta }`, `400`, `401`, `403`     |
| `GET /api/v1/admin/booking-requests/:id` (`getBookingRequest`)      | none                                                                | `200`, `400`, `401`, `403`, `404`               |
| `PATCH /api/v1/admin/booking-requests/:id` (`updateBookingRequest`) | `status`, `cancelReason`, `quotationId` (all optional)              | `200`, `400`, `401`, `403`, `404`, `409`, `422` |

## Data and transaction behavior

- No migration: the table, with `updated_by_id`, comes from M5-04.
- One PATCH is one update; status changes use a condition on the current status, so two staff at once cannot both win.

## Authorization behavior

| Role                                          | List and detail | Change |
| --------------------------------------------- | --------------- | ------ |
| `super_admin`, `admin`, `sales`, `operations` | all requests    | yes    |
| `accounts`                                    | all requests    | `403`  |
| `customer`                                    | `403`           | `403`  |
| guest                                         | `401`           | `401`  |

A `sales` user may only link quotations they can see (their leads); others answer `404` `Quotation not found`.

## Error behavior

| Case                                        | Status | Message                                      |
| ------------------------------------------- | ------ | -------------------------------------------- |
| Bad query, body or `id`                     | `400`  | the standard validation message              |
| Request missing                             | `404`  | `Booking request not found`                  |
| Quotation missing, archived or not caller's | `404`  | `Quotation not found`                        |
| Status change not allowed                   | `409`  | `This request is already <status>`           |
| Quotation of another customer               | `422`  | `This quotation belongs to another customer` |

## Observability behavior

Each change logs the request id, the new status and the actor id at `log` level; reasons and customer data are never logged.

## Decisions (owner, December 3rd, 2026)

- Q1 A: booking requests stay in their own list; sales add a manual lead to quote.

## Implementation notes

- Filters follow the M3-09 style: `status` and `kind` each take several values, with `statusMode` and `kindMode` (`include` or `exclude`).
- A change made at the same moment by someone else answers `409` `This request was just changed; reload and try again`.
- A draft quotation can be linked; the customer sees it only once it is sent.

## Test evidence

Red (tests before the code): unit 1 file failed (logic module missing); HTTP 8 failed: the routes answered `404`.

Green (after the code): full run, unit 65 files, 923 tests; HTTP 54 files, 535 of 535. Lint, format check and typecheck clean; `openapi:export` only adds paths and schemas (none changed).

| AC    | Level | File                                                | Test name                                 |
| ----- | ----- | --------------------------------------------------- | ----------------------------------------- |
| AC-1  | e2e   | `test/admin-booking-requests.e2e-spec.ts`           | `new request is the first row`            |
| AC-2  | e2e   | `test/admin-booking-requests.e2e-spec.ts`           | `status, kind and q filters`              |
| AC-3  | e2e   | `test/admin-booking-requests.e2e-spec.ts`           | `row and detail have the customer`        |
| AC-4  | unit  | `src/booking-requests/booking-status.logic.spec.ts` | `allowed status changes`                  |
| AC-4  | e2e   | `test/admin-booking-requests.e2e-spec.ts`           | `confirms pending, cancelled 409`         |
| AC-5  | e2e   | `test/admin-booking-requests.e2e-spec.ts`           | `cancel needs a reason; customer sees it` |
| AC-6  | e2e   | `test/admin-booking-requests.e2e-spec.ts`           | `links own customer's quotation only`     |
| AC-7  | e2e   | `test/admin-booking-requests.e2e-spec.ts`           | `records who changed it`                  |
| roles | e2e   | `test/admin-booking-requests.e2e-spec.ts`           | `each role allowed or forbidden`          |
