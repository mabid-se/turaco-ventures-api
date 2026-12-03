# M5-03 Customer payments and receipts (`/me/payments`)

Status: draft
Repo: api
Related spec: M6 payments and receipts (not written yet); web M5 customer account
Drafted: December 3rd, 2026
Blocked by: the `payment` table, receipt numbers (`RC-YYYY-####`) and the receipt PDF, which are M6 work (Q1)
Notes: `docs/specs/m5-03-me-payments-and-receipts.notes.md` (owner Q&A)

## Goal

A signed-in customer sees the payments Turaco Ventures recorded for them and downloads each receipt PDF.

## Non-goals

- No online payment; payments stay offline and staff record them (M6).
- No recording, editing or deleting payments here.

## Acceptance criteria

AC-1 Own payments only
Given payments recorded for Ayesha and for Bilal
When Ayesha calls the list
Then she gets only hers, newest paid first, paginated.

AC-2 Row shape
Given one of her payments
When the list is read
Then the row has `id`, `receiptNumber`, `amount` (whole PKR), `method`, `paidAt`, `reference`, and what it paid for (`quotationNumber` or trip title).

AC-3 No internal data
Given any payment
When it is read
Then it never has the staff note, who received it, or another customer's data.

AC-4 Receipt PDF
Given one of her payments
When she calls the receipt route
Then she gets the same receipt PDF staff download (M6), as `application/pdf`.

AC-5 Someone else's receipt
Given Bilal's payment id, or an archived payment
When Ayesha calls the receipt route
Then the answer is `404`.

## Affected modules

- The M6 payments module: a customer controller reusing its receipt renderer.
- No permission change: `payments:read:own` exists.

## API contract

| Method and path (operation)                                   | Request            | Responses                             |
| ------------------------------------------------------------- | ------------------ | ------------------------------------- |
| `GET /api/v1/me/payments` (`listMyPayments`)                  | `page`, `pageSize` | `200` `{ data, meta }`, `401`, `403`  |
| `GET /api/v1/me/payments/:id/receipt` (`getMyPaymentReceipt`) | none               | `200` PDF, `400`, `401`, `403`, `404` |

## Data and transaction behavior

- Read only; no migration of its own.
- A payment is hers when its quotation or trip run belongs to her account.

## Authorization behavior

| Role           | `/me/payments` (`payments:read:own`) |
| -------------- | ------------------------------------ |
| `customer`     | own payments only                    |
| any staff role | `403`                                |
| guest          | `401`                                |

## Error behavior

| Case                          | Status | Message                         |
| ----------------------------- | ------ | ------------------------------- |
| `id` not a UUID               | `400`  | the standard validation message |
| Not hers, archived or missing | `404`  | `Payment not found`             |

## Observability behavior

A receipt PDF failure logs the payment id at `error` level; amounts and names are never logged.

## Decisions (owner, December 3rd, 2026)

- Q1 A: built right after the M6 payments slice; M5 ships without it.

## Test evidence

| AC    | Level | File                           | Test name                                |
| ----- | ----- | ------------------------------ | ---------------------------------------- |
| AC-1  | e2e   | `test/me-payments.e2e-spec.ts` | `two customers never see each other's`   |
| AC-2  | e2e   | `test/me-payments.e2e-spec.ts` | `row shape, newest first`                |
| AC-3  | e2e   | `test/me-payments.e2e-spec.ts` | `no staff note or receiver`              |
| AC-4  | e2e   | `test/me-payments.e2e-spec.ts` | `downloads own receipt PDF`              |
| AC-5  | e2e   | `test/me-payments.e2e-spec.ts` | `other's or archived receipt 404`        |
| roles | e2e   | `test/me-payments.e2e-spec.ts` | `customer allowed, staff 403, guest 401` |
