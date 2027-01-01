# M6-03 Payments and receipt numbers

Status: implemented
Repo: api
Related spec: API `M6-01` (trip runs), `M6-04` (receipt PDF and WhatsApp text, later), `M5-03` (`/me/payments`, built after this); web M6 payments ledger
Drafted: December 5th, 2026
Approved: December 5th, 2026 (owner)
Implemented: December 5th, 2026
Notes: `docs/specs/M6/m6-03-payments-and-receipt-numbers.notes.md`

## Goal

Accounts record the money a customer pays for a trip run (cash, bank transfer, wallet, cheque). Each payment gets its own receipt number, `RC-2026-0001`.

## Non-goals

- No receipt PDF and no WhatsApp text (M6-04); no `/me/payments` (M5-03).
- No online payment (decision 7); no refunds or negative amounts.
- No profit, expenses total or reports (M6-05, M6-06); no audit log table (M7-01).

## Acceptance criteria

AC-1 Record a payment
Given the Hunza trip run
When accounts sends 50,000 PKR, method `bank_transfer` and reference `TRX-88213`
Then it is saved with the next receipt number, `receivedBy` set to them and `paidAt` set to now when not sent.

AC-2 Receipt numbers
Given the last receipt this year (Pakistan time) is `RC-2026-0007`
When the next payment is recorded
Then it gets `RC-2026-0008`; the first payment of 2027 gets `RC-2027-0001`.

AC-3 Two at the same moment
Given two payments are recorded at the same time
When both are saved
Then they get two different, back-to-back numbers and neither request fails.

AC-4 A number is never reused
Given payment `RC-2026-0008` is archived
When the next payment is recorded
Then it gets `RC-2026-0009`; a failed save does not use up a number.

AC-5 List and totals (Q3)
Given a run from a 120,000 PKR quotation with payments of 50,000 and 30,000
When staff list its payments
Then rows come latest `paidAt` first, with `totals` `{ expected: 120000, received: 80000, balanceDue: 40000 }`.

AC-6 Run without a quotation
Given a run made from scratch
When its payments are listed
Then `expected` and `balanceDue` are `null`; `received` is still the sum.

AC-7 Correct a payment (Q1)
Given a payment with the wrong amount or reference
When accounts edits it
Then the amount, method, `paidAt`, reference and note can change; the receipt number and run never do.

AC-8 Archive
Given a payment
When accounts deletes it
Then it is archived (decision 38): gone from list, detail and totals (`404`), still in the database.

AC-9 Which runs take payments
Given an archived trip run, or a run of any status
When a payment is added to it
Then an archived run answers `404`; any other status is allowed (as M6-02 Q3 A).

AC-10 Who sees what (Q2)
Given Sana (sales) is assigned the lead behind the Hunza quotation and not the Skardu one
When she lists payments on both runs
Then Hunza works and Skardu answers `404`; operations gets `403` everywhere (decision 29).

## Affected modules

- New `src/payments/` (controller, service, DTOs, `payments.logic.ts` for the number format and totals).
- `src/auth/permissions.ts`: new `payments:read:all` (every role with `payments:read` except `sales`; Q2).
- Prisma: new `Payment` and `ReceiptNumberCounter` models, one enum (migration below).

## API contract

| Method and path (operation)                                        | Request                                                                    | Responses                                                  |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `GET /api/v1/admin/trip-runs/:id/payments` (`listTripRunPayments`) | `page`, `pageSize`                                                         | `200` `{ data, meta, totals }`, `400`, `401`, `403`, `404` |
| `POST /api/v1/admin/trip-runs/:id/payments` (`createPayment`)      | `amount`, `method`, `paidAt`, `reference`, `note`                          | `201`, `400`, `401`, `403`, `404`                          |
| `GET /api/v1/admin/payments/:id` (`getPayment`)                    | none                                                                       | `200`, `400`, `401`, `403`, `404`                          |
| `PATCH /api/v1/admin/payments/:id` (`updatePayment`)               | same fields as create, all optional; `reference`, `note` clear with `null` | `200`, `400`, `401`, `403`, `404`                          |
| `DELETE /api/v1/admin/payments/:id` (`archivePayment`)             | none                                                                       | `204`, `400`, `401`, `403`, `404`                          |

Payment: `id`, `receiptNumber`, `tripRun` (`id`, `title`), `amount`, `method` (`cash`, `bank_transfer`, `mobile_wallet`, `cheque`, `other`), `paidAt`, `reference`, `note`, `receivedBy` (`id`, `name`), `createdAt`, `updatedAt`.

Limits: amount whole PKR 1 to 10,000,000; `paidAt` not in the future (5 minutes of clock drift allowed, as M6-02); reference up to 100 characters; note up to 500. A negative `balanceDue` means the customer paid more than expected.

## Data and transaction behavior

- Migration `m6_03_payments`: new enum `payment_method`, new tables `payment` (columns as database reference 6.5, `trip_run_id` required, plus timestamps and `deleted_at`) and `receipt_number_counter` (year, last serial). Additive only; an amount check (above 0) and a unique receipt number.
- Recording a payment raises the year's counter and saves the row in one transaction, like `QT-` numbers (M4-03): the counter row is locked while one save runs, so a second save waits for the next number.
- The year is the Pakistan year on the day it is recorded, not `paidAt`.
- Edit and archive each run in one transaction that also checks the run is not archived.
- `expected` is the linked quotation's `total`; `received` sums the run's live payments.

## Authorization behavior

| Role                      | List and detail            | Record, edit, archive |
| ------------------------- | -------------------------- | --------------------- |
| `super_admin`, `accounts` | all runs                   | yes                   |
| `admin`                   | all runs                   | `403`                 |
| `sales`                   | runs from their leads (Q2) | `403`                 |
| `operations`, `customer`  | `403`                      | `403`                 |
| guest                     | `401`                      | `401`                 |

Follows section 7 and decision 29. Sales' other runs answer `404`, as their other quotations do.

## Error behavior

| Case                                     | Status | Message                         |
| ---------------------------------------- | ------ | ------------------------------- |
| Bad body, query or `id`; future `paidAt` | `400`  | the standard validation message |
| Run missing, archived or not sales' own  | `404`  | `Trip run not found`            |
| Payment missing or archived              | `404`  | `Payment not found`             |
| Role without the permission              | `403`  | the standard forbidden message  |

## Observability behavior

Record, edit and archive log the payment id, receipt number, run id, actor id and changed field names at `log` level. Never the amount, reference, note or customer name.

## Decisions (owner, December 5th, 2026)

- Q1 A: a mistake is fixed by editing the payment; the receipt number stays (AC-7).
- Q2 B: sales sees payments only on runs from quotations of leads assigned to them (AC-10).
- Q3 A: the list carries `expected`, `received` and `balanceDue` (AC-5, AC-6).
- Q4 A: payments go only on trip runs; staff create the run from the quotation first.

## Implementation notes

- Migration `20261205220000_m6_03_payments`: SQL from the schema difference, plus by hand an amount check (above 0). Applied to the test database only.
- Receipt numbers use one counter row per year, raised with a single insert-or-update inside the save's transaction, as `QT-` numbers do; four saves at once got `0001` to `0004`.
- Sales' scope is the trip run's quotation's lead (`assignedToId`); a run made from scratch is hidden from sales.
- Extra fields such as `receiptNumber` or `tripRunId` in a `PATCH` body are dropped by validation, so they never change.

## Test evidence

Red (tests before the code): unit 2 files failed (`payments.logic.js` missing; 4 permission cells for `payments:read:all`); HTTP 3 files failed (`payments.logic.js` missing; 5 routes missing from the audit).

Green (after the code): full local run, unit 68 files, 974 tests; HTTP 59 files, 575 of 575. Lint, format check and typecheck clean; `openapi:export` adds 2 paths and 7 schemas, nothing existing changed.

| AC    | Level | File                                          | Test name                                    |
| ----- | ----- | --------------------------------------------- | -------------------------------------------- |
| AC-1  | e2e   | `test/admin-payments.e2e-spec.ts`             | `records a payment; paidAt defaults to now`  |
| AC-2  | unit  | `src/payments/payments.logic.spec.ts`         | `formats RC-YYYY-#### and the Pakistan year` |
| AC-2  | e2e   | `test/admin-payments.e2e-spec.ts`             | `next number, new year starts at 0001`       |
| AC-3  | e2e   | `test/admin-payments-concurrency.e2e-spec.ts` | `two at once get two numbers`                |
| AC-4  | e2e   | `test/admin-payments.e2e-spec.ts`             | `archived number not reused, no gap on fail` |
| AC-5  | unit  | `src/payments/payments.logic.spec.ts`         | `totals and balance due`                     |
| AC-5  | e2e   | `test/admin-payments.e2e-spec.ts`             | `list order and totals`                      |
| AC-6  | e2e   | `test/admin-payments.e2e-spec.ts`             | `run without quotation: null expected`       |
| AC-7  | e2e   | `test/admin-payments.e2e-spec.ts`             | `edit keeps receipt number and run`          |
| AC-8  | e2e   | `test/admin-payments.e2e-spec.ts`             | `archive hides it from list and totals`      |
| AC-9  | e2e   | `test/admin-payments.e2e-spec.ts`             | `archived run 404, any status allowed`       |
| AC-10 | e2e   | `test/admin-payments.e2e-spec.ts`             | `sales own runs only; operations 403`        |
| roles | e2e   | `test/admin-payments.e2e-spec.ts`             | `each role allowed or forbidden`             |
