# M6-04 Receipt PDF and WhatsApp text

Status: implemented
Repo: api
Related spec: API `M6-03` (payments), `M4-05` (quotation PDF), `M4-07` (quotation WhatsApp text), `M5-03` (`/me` receipt, later); web M6 payments ledger
Drafted: December 5th, 2026
Approved: December 5th, 2026 (owner)
Implemented: December 5th, 2026
Notes: `docs/specs/M6/m6-04-receipt-pdf-and-whatsapp-text.notes.md`

## Goal

Staff download a branded PDF receipt for a saved payment, or copy a WhatsApp message about it, to send to the customer. Both are built from the saved payment and its trip run.

## Non-goals

- No customer download from `/me` (M5-03 reuses this layout); no emailing or sending from the API.
- No stored PDF files (made fresh on each request); no Urdu in the PDF; no staff-editable templates.

## Acceptance criteria

AC-1 Download
Given a saved payment `RC-2026-0008` the caller can read
When they call the receipt route
Then the answer is `200`, type `application/pdf`, file name `RC-2026-0008.pdf`, and the body starts with `%PDF`.

AC-2 Header
Given any payment
When its receipt is opened
Then it shows the logo, the company details (M4-05), the title "Payment receipt", the receipt number and the payment date.

AC-3 Customer and trip
Given a payment on the Hunza trip run
When its receipt is opened
Then it shows the run's customer name, the run title and "May 12th, 2026 to May 16th, 2026".

AC-4 Payment block
Given a 50,000 PKR `bank_transfer` with reference `TRX-88213`
When its receipt is opened
Then it shows `PKR 50,000`, "Bank transfer" and the reference; without a reference that row is left out.

AC-5 Totals at this receipt (Q2)
Given a 120,000 PKR quotation and payments of 50,000 (`RC-2026-0008`) then 30,000 (`RC-2026-0011`)
When the receipt for `RC-2026-0008` is opened, today or later
Then it shows total `PKR 120,000`, paid so far `PKR 50,000`, balance due `PKR 70,000`.

AC-6 Run without a quotation, or overpaid
Given a run made from scratch, or payments above the expected total
When a receipt is made
Then the first shows only "Paid so far"; the second shows "Fully paid" instead of a balance.

AC-7 No internal data
Given any role, including `super_admin`
When the PDF or the text is made
Then it never contains the payment note, expenses, costs, margin, vendor names, or the customer's phone or email.

AC-8 Dates in words
Given any date in the PDF or the text
When it is written
Then it reads like `May 12th, 2026` in Pakistan time, through the one date helper.

AC-9 WhatsApp text (Q3)
Given the same payment
When the text route is called with `?lang=en` (or none) or `?lang=ur`
Then the answer is `200` `{ lang, text }`, following that column of Templates, with the same numbers and dates as the PDF.

AC-10 Optional rows left out
Given a payment with no reference, on a run without a quotation
When its text is made
Then the Reference and Balance rows are left out, with no empty labels.

## Affected modules

- `src/payments/`: new receipt PDF and WhatsApp text routes (own controller, as M4-05), pure builders for the receipt view and the text.
- New `src/pdf/receipt.template.ts` (layout only). Reuses `company.constants.ts`, `formatDate`, `formatPkr`.
- No migration, no new dependency.

## API contract

| Method and path (operation)                                               | Request                   | Responses                                          |
| ------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------- |
| `GET /api/v1/admin/payments/:id/receipt` (`getPaymentReceipt`)            | none                      | `200` PDF file, `400`, `401`, `403`, `404`         |
| `GET /api/v1/admin/payments/:id/whatsapp-text` (`getPaymentWhatsappText`) | query `lang`: `en` / `ur` | `200` `{ lang, text }`, `400`, `401`, `403`, `404` |

- PDF: `Content-Disposition: attachment; filename="RC-2026-0008.pdf"`; errors stay JSON; `text` is plain text with `\n` line breaks and WhatsApp `*bold*` marks.

## Templates

`{x}` is filled from the payment and its run; rows marked * are left out when empty (AC-10).

| Row         | English                                                           | Urdu                                                            |
| ----------- | ----------------------------------------------------------------- | --------------------------------------------------------------- |
| Greeting    | `Assalam o Alaikum {name},`                                       | `السلام علیکم {name}،`                                          |
| Intro       | `Thank you, we have received your payment. Receipt *{number}*:`   | `شکریہ، ہمیں آپ کی ادائیگی موصول ہو گئی ہے۔ رسید *{number}*:`   |
| Trip        | `🧭 Trip: {title} ({start} to {end})`                             | `🧭 ٹرپ: {title} ({start} سے {end})`                            |
| Amount      | `💰 Amount: *PKR {amount}* on {paidAt}`                           | `💰 رقم: *PKR {amount}*، تاریخ {paidAt}`                        |
| Method      | `💳 Method: {method}`                                             | `💳 طریقہ: {method}`                                            |
| Reference * | `🔖 Reference: {reference}`                                       | `🔖 حوالہ: {reference}`                                         |
| Paid        | `✅ Paid so far: PKR {received}` (`of PKR {expected}` when known) | `✅ اب تک ادا شدہ: PKR {received}` (`کل PKR {expected} میں سے`) |
| Balance *   | `⏳ Balance due: PKR {balance}` or `Fully paid`                   | `⏳ بقایا رقم: PKR {balance}` or `مکمل ادائیگی ہو گئی`          |
| Contact     | `Questions? WhatsApp {whatsapp} or call {phone}.`                 | `سوالات کے لیے واٹس ایپ کریں {whatsapp} یا کال کریں {phone}۔`   |

Method words: Cash, Bank transfer, Mobile wallet, Cheque, Other (Urdu: نقد، بینک ٹرانسفر، موبائل والٹ، چیک، دیگر).

## Data and transaction behavior

Read only: the payment, its trip run, the run's quotation total and the run's live payments. No write, no transaction. "Paid so far" counts live payments up to this one by `paidAt`, then receipt number (Q2).

## Authorization behavior

Same as reading the payment (`payments:read`, M6-03; Q1 A).

| Role                               | Receipt PDF and text                            |
| ---------------------------------- | ----------------------------------------------- |
| `super_admin`, `accounts`, `admin` | every payment                                   |
| `sales`                            | payments on runs from their leads; others `404` |
| `operations`, `customer` / guest   | `403` / `401`                                   |

## Error behavior

| Case                                                 | Status | Message                         |
| ---------------------------------------------------- | ------ | ------------------------------- |
| `id` not a UUID                                      | `400`  | the standard validation message |
| `lang` not `en` or `ur`                              | `400`  | `lang must be one of: en, ur`   |
| Payment or its run missing, archived, not sales' own | `404`  | `Payment not found`             |
| PDF could not be built                               | `500`  | the standard 500                |

## Observability behavior

Each request logs the payment id, receipt number, `lang` (text only) and actor id at `log` level. Never names, amounts, references or the text. A PDF build failure logs at `error` level.

## Decisions (owner, December 5th, 2026)

- Q1 A: anyone who can read the payment gets its receipt and text (Authorization behavior).
- Q2 A: totals stop at this receipt, so a reprint never changes (AC-5).
- Q3 A: WhatsApp text in English and Urdu (AC-9).
- Q4 A: no staff name on the PDF or in the text.

## Implementation notes

- Two routes in their own `payment-receipt.controller.ts`; the sales scope moved to `payment-scope.ts`, shared by both controllers. A PDF build failure is logged by the global error filter.
- The shared PDF header, logo and page settings moved to `src/pdf/pdf-layout.ts`; the quotation PDF now uses it too (its tests still pass).

## Test evidence

Red (tests before the code): unit 2 files failed (`receipt.logic.js`, `receipt-whatsapp.logic.js` missing); HTTP 10 failed (both routes `404 Cannot GET`; the route audit missed 2 paths).

Green (after the code): full local run, unit 70 files, 988 tests; HTTP 60 files, 584 of 584. Lint, format check and typecheck clean; `openapi:export` adds 2 paths and 1 schema, nothing existing changed.

| AC         | Level | File                                          | Test name                                   |
| ---------- | ----- | --------------------------------------------- | ------------------------------------------- |
| AC-1       | e2e   | `test/payments-receipt.e2e-spec.ts`           | `downloads a PDF named by receipt number`   |
| AC-2, AC-3 | unit  | `src/payments/receipt.logic.spec.ts`          | `header, customer and trip block`           |
| AC-4       | unit  | `src/payments/receipt.logic.spec.ts`          | `amount, method word, optional reference`   |
| AC-5       | unit  | `src/payments/receipt.logic.spec.ts`          | `totals up to this receipt`                 |
| AC-5       | e2e   | `test/payments-receipt.e2e-spec.ts`           | `later payment does not change old receipt` |
| AC-6       | unit  | `src/payments/receipt.logic.spec.ts`          | `no quotation; overpaid shows fully paid`   |
| AC-7       | unit  | `src/payments/receipt-whatsapp.logic.spec.ts` | `no note, cost or contact data`             |
| AC-8       | unit  | `src/payments/receipt-whatsapp.logic.spec.ts` | `dates in words in both languages`          |
| AC-9       | e2e   | `test/payments-receipt.e2e-spec.ts`           | `English by default, Urdu with lang=ur`     |
| AC-10      | unit  | `src/payments/receipt-whatsapp.logic.spec.ts` | `empty rows left out`                       |
| roles      | e2e   | `test/payments-receipt.e2e-spec.ts`           | `each role allowed or forbidden; 404s`      |
