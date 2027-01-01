# M5-03 Customer payments and receipts (`/me/payments`)

Status: implemented
Repo: api
Related spec: API `M6-03` (payments, receipt numbers), `M6-04` (receipt PDF); web `M5-10` mockup `m5-05-my-payments` (My payments)
Drafted: December 3rd, 2026; refreshed December 10th, 2026 on the built M6 payments
Approved: December 10th, 2026
Notes: `docs/specs/M5/m5-03-me-payments-and-receipts.notes.md` (owner Q&A)

## Goal

A signed-in customer sees the payments Turaco Ventures recorded for their trips and downloads each receipt PDF.

## Non-goals

- No online payment; payments stay offline and staff record them (M6-03).
- No recording, editing or archiving payments here.
- No WhatsApp receipt text for the customer (staff send it, M6-04).
- No balance or "amount due" in the list; the receipt PDF already shows paid so far.

## Acceptance criteria

AC-1 Own payments only
Given payments recorded on Ayesha's trip run and on Bilal's
When Ayesha calls the list
Then she gets only hers, newest `paidAt` first (then receipt number, newest first), paginated.

AC-2 Row shape
Given one of her payments
When the list is read
Then the row has `id`, `receiptNumber`, `amount` (whole PKR), `method`, `paidAt` (UTC ISO), `reference`, `quotationId`, `quotationNumber` and `tripTitle`.

AC-3 What it paid for
Given a run made from quotation `QT-2026-0012`, and a run with no quotation
When the list is read
Then the first row has its `quotationId` and `quotationNumber: "QT-2026-0012"` (the web links it to My quotes); the second has both `null`.
`tripTitle` is the run's title on both. The quotation fields are also `null` when that quotation is archived or not hers.

AC-4 No internal data
Given any payment
When it is listed or its receipt is downloaded
Then the staff note, who recorded it, and the run's internal notes never appear.

AC-5 Archived and empty
Given an archived payment, or a payment on an archived run
When Ayesha calls the list
Then it is not listed. A customer with no payments gets `data: []` and `total: 0`.

AC-6 Receipt PDF
Given one of her payments
When she calls the receipt route
Then she gets the same PDF staff download (M6-04), as `application/pdf`, named like `RC-2026-0001.pdf`.

AC-7 Someone else's receipt
Given Bilal's payment id, an archived payment, or an unknown id
When Ayesha calls the receipt route
Then the answer is `404` `Payment not found`.

AC-8 Account linked later
Given a run made from Ayesha's quotation before staff linked her lead to her account (M5-06)
When Ayesha calls the list or the receipt route
Then the payment is hers (Q1 A).

## Affected modules

- `src/payments`: a new customer controller and a small read service, reusing the M6-04 receipt renderer.
- No permission change: `payments:read:own` (customer) already exists.

## API contract

| Method and path (operation)                                   | Request            | Responses                             |
| ------------------------------------------------------------- | ------------------ | ------------------------------------- |
| `GET /api/v1/me/payments` (`listMyPayments`)                  | `page`, `pageSize` | `200` `{ data, meta }`, `401`, `403`  |
| `GET /api/v1/me/payments/:id/receipt` (`getMyPaymentReceipt`) | none               | `200` PDF, `400`, `401`, `403`, `404` |

- Row fields as AC-2; `method` is one of `cash`, `bank_transfer`, `mobile_wallet`, `cheque`, `other`.
- Pagination uses the standard `page` and `pageSize` and the standard `meta`.
- Swagger tag `Me`, like the other `/me` routes; `openapi.json` gains the two paths and one row schema.

## Data and transaction behavior

- Read only; no migration, no transaction.
- A payment is hers when it is live and its run is live and the run's account, or the run's quotation's account, is hers (Q1 A).
- A cancelled run's payments are still shown: the money was really received.

## Authorization behavior

| Role           | Both routes (`payments:read:own`) |
| -------------- | --------------------------------- |
| `customer`     | own payments only (AC-1, AC-8)    |
| any staff role | `403`                             |
| guest          | `401`                             |

The customer id always comes from the session, never from the request.

## Error behavior

| Case                          | Status | Message                         |
| ----------------------------- | ------ | ------------------------------- |
| `id` not a UUID               | `400`  | the standard validation message |
| Not hers, archived or missing | `404`  | `Payment not found`             |
| Bad `page` or `pageSize`      | `400`  | the standard validation message |

## Observability behavior

- A receipt download logs the payment id, receipt number and customer id at `log` level, like M6-04.
- A PDF failure logs the payment id at `error` level. Amounts, names and references are never logged.

## Decisions

- December 3rd, 2026, Q1 A: built after the M6 payments slice (M6-03 and M6-04 were built on December 5th, 2026).
- December 10th, 2026, Q1 A: a run made before the lead was linked (M5-06) is hers through its quotation's account; no migration.
- December 10th, 2026: rows carry `quotationId` because the approved web mockup links the quote number to the quote.

## Test evidence

| AC         | Level | File                                     | Test name                                |
| ---------- | ----- | ---------------------------------------- | ---------------------------------------- |
| AC-1       | e2e   | `test/me-payments.e2e-spec.ts`           | `two customers never see each other's`   |
| AC-2       | e2e   | `test/me-payments.e2e-spec.ts`           | `row shape, newest first`                |
| AC-2, AC-3 | unit  | `src/payments/me-payments.logic.spec.ts` | `toMyPayment` (4 tests)                  |
| AC-3       | e2e   | `test/me-payments.e2e-spec.ts`           | `quotation number or null`               |
| AC-4       | e2e   | `test/me-payments.e2e-spec.ts`           | `no staff note or receiver`              |
| AC-5       | e2e   | `test/me-payments.e2e-spec.ts`           | `archived hidden, empty list`            |
| AC-6       | e2e   | `test/me-payments.e2e-spec.ts`           | `downloads own receipt PDF`              |
| AC-7       | e2e   | `test/me-payments.e2e-spec.ts`           | `other's, archived or unknown 404`       |
| AC-8       | e2e   | `test/me-payments.e2e-spec.ts`           | `run linked through its quotation`       |
| roles      | e2e   | `test/me-payments.e2e-spec.ts`           | `customer allowed, staff 403, guest 401` |

Red (December 10th, 2026): the unit file failed with "Cannot find module './me-payments.logic.js'"; all 9 HTTP tests failed with `404` "Cannot GET /api/v1/me/payments" (no route yet).

Green: unit 4 of 4; `test/me-payments.e2e-spec.ts` 9 of 9, with `test/payments-receipt.e2e-spec.ts` (M6-04) still 9 of 9 after the shared receipt change. Lint, format check and typecheck clean; `openapi.json` gains the two paths and `MyPaymentDto`, `MyPaymentListDto`.
Full local run: unit 1,099 of 1,099; HTTP 667 of 668, the one failure being the route audit list in `test/route-permissions.e2e-spec.ts`, which gained the two new guarded paths and then passed (668 of 668).

## Implementation notes

- The customer receipt reuses the M6-04 receipt service; only the "which runs" filter differs (staff scope or the customer's own runs).
- The Swagger tag is `Me`, like every other `/me` route, so the web client keeps them together.
- No extra failure log: the global error handler already logs a `500` at `error` level with the request path (which holds the payment id).
