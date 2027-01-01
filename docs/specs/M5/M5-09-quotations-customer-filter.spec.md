# M5-09 Customer filter on the staff quotations list

Status: implemented
Repo: api
Related spec: API `M4-03` (quotations list), `M5-05` (link a quotation to a booking request); web `M5-06` (booking requests screen, Q1 B)
Drafted: December 10th, 2026
Approved: December 10th, 2026
Notes: `docs/specs/M5/m5-09-quotations-customer-filter.notes.md`

## Goal

Staff can list only one customer's quotations, so the booking request sheet offers only quotations that can really be linked to that request.

## Non-goals

- No new endpoint, no change to the list row or to linking itself (M5-05).
- No search by customer name or email; the filter takes the customer account id.
- No customer filter on other lists (leads, trip runs, payments).

## Acceptance criteria

AC-1 Only that customer's quotations
Given quotations of Hina's account, of Bilal's account, and of a lead with no account
When staff call the list with `customerId` set to Hina's id
Then only Hina's quotations are listed, newest first, with the usual `meta`.

AC-2 Same rule as linking
Given a quotation the list returns for Hina
When staff link it to Hina's booking request (M5-05)
Then it is accepted; any quotation the filter leaves out would answer `422` there.

AC-3 Works with the other filters
Given Hina's quotations `QT-2026-0012` (sent) and `QT-2026-0015` (draft)
When staff add `q=0012`, or `status=draft`, to `customerId`
Then only the matching one is listed (every filter combines with AND).

AC-4 Sales scope still applies
Given Hina's quotations on two leads, one assigned to Sana (sales) and one to someone else
When Sana filters by Hina's id
Then she sees only the quotation of her own lead.

AC-5 No match
Given a customer id with no quotations, or an id of no account at all
When staff filter by it
Then the answer is `200` with `data: []` and `total: 0`.

AC-6 Archived hidden
Given an archived quotation of Hina's
When staff filter by Hina's id
Then it is not listed, as in the unfiltered list.

AC-7 Bad id
Given `customerId=abc`
When staff call the list
Then the answer is `400` with the standard validation message.

## Affected modules

- `src/quotations`: the list query (one new optional parameter) and the list filters.
- `openapi.json`: `listQuotations` gains the `customerId` query parameter.

## API contract

| Method and path (operation)                       | Request                                             | Responses                                   |
| ------------------------------------------------- | --------------------------------------------------- | ------------------------------------------- |
| `GET /api/v1/admin/quotations` (`listQuotations`) | existing filters plus `customerId` (UUID, optional) | `200` `{ data, meta }`, `400`, `401`, `403` |

- `customerId` is the customer's account id: the booking request's `customer.id` in M5-05.
- Leaving it out keeps today's behavior exactly.

## Data and transaction behavior

- Read only; no migration, no transaction.
- A quotation is the customer's when its account is that customer. This is the same check M5-05 uses before linking.
- A quotation gets its account from its lead when it is made or duplicated, and when staff link the lead (M5-06).

## Authorization behavior

| Role                                             | `listQuotations` with `customerId`          |
| ------------------------------------------------ | ------------------------------------------- |
| `super_admin`, `admin`, `operations`, `accounts` | all of that customer's quotations           |
| `sales`                                          | only those on leads assigned to them (AC-4) |
| `customer`                                       | `403` (unchanged)                           |
| guest                                            | `401` (unchanged)                           |

## Error behavior

| Case                          | Status | Message                         |
| ----------------------------- | ------ | ------------------------------- |
| `customerId` not a UUID       | `400`  | the standard validation message |
| Unknown or unused customer id | `200`  | empty list (AC-5), never `404`  |

## Observability behavior

Not applicable: a read-only filter; nothing new is logged.

## Decisions

- December 10th, 2026, Q1 A: the parameter is `customerId` (the booking request's `customer.id`).

## Test evidence

| AC    | Level | File                                           | Test name                                  |
| ----- | ----- | ---------------------------------------------- | ------------------------------------------ |
| AC-1  | e2e   | `test/quotations-customer-filter.e2e-spec.ts`  | `lists only that customer's quotations`    |
| AC-2  | e2e   | `test/quotations-customer-filter.e2e-spec.ts`  | `every listed quotation can be linked`     |
| AC-3  | e2e   | `test/quotations-customer-filter.e2e-spec.ts`  | `combines with q and status`               |
| AC-4  | e2e   | `test/quotations-customer-filter.e2e-spec.ts`  | `sales sees only their leads'`             |
| AC-5  | e2e   | `test/quotations-customer-filter.e2e-spec.ts`  | `no match is an empty list`                |
| AC-6  | e2e   | `test/quotations-customer-filter.e2e-spec.ts`  | `archived quotation hidden`                |
| AC-7  | e2e   | `test/quotations-customer-filter.e2e-spec.ts`  | `non-UUID customerId is 400`               |
| roles | e2e   | `test/quotations-admin.e2e-spec.ts` (existing) | `each role allowed or forbidden per route` |

Red (December 10th, 2026): all 7 tests in `test/quotations-customer-filter.e2e-spec.ts` failed because `customerId` was ignored (every quotation listed, `abc` answered `200`). AC-3, AC-4 and AC-6 first passed by chance, so each gained another customer's quotation that would match without the filter; then all 7 failed.

Green: 7 of 7, with `test/quotations-admin.e2e-spec.ts` (M4-03) still 10 of 10. Lint, format check and typecheck clean; `openapi.json` gains the `customerId` query parameter on `listQuotations`.
Full local run: unit 1,099 of 1,099; HTTP 675 of 675.

## Implementation notes

- One optional query field and one extra list condition; the list, its row and the M5-05 link check are unchanged.
- The route audit test is unchanged: no new path was added.
