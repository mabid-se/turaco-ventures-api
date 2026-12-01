# M4-05 Quotation PDF

Status: approved
Repo: api
Related spec: API `M4-03-quotation-crud-and-preview`, `M4-04-quotation-numbering-and-status`; web `M4` quotation builder (download button)
Drafted: December 1st, 2026
Approved: December 1st, 2026 (owner)
Notes: `docs/specs/m4-05-quotation-pdf.notes.md` (owner Q&A)

## Goal

Staff download a branded PDF of a saved quotation to send to the customer. The PDF shows only customer-facing data, built from the saved quotation, never recalculated.

## Non-goals

- No share link, public quote or WhatsApp text (M4-06, M4-07); no emailing the PDF.
- No customer download from `/me` (M5); no Urdu in the PDF; no stored PDF files (made fresh on each request).
- Downloading does not change the status; staff still mark it `sent` (M4-04).

## Acceptance criteria

AC-1 Download
Given a saved quotation the caller can read
When they call the PDF route
Then the answer is `200`, type `application/pdf`, file name `QT-2026-0001.pdf`, and the body starts with `%PDF`.

AC-2 Header and branding
Given any quotation
When its PDF is opened
Then it shows the logo, the company details (see Company details), the quote number and the issue date.

AC-3 Customer and trip block
Given a quotation on a lead
When its PDF is opened
Then it shows the lead's name, the quote type, the travel start date (if set) and "Valid until May 12th, 2026".

AC-4 Lines and totals
Given a quotation with lines and a discount
When its PDF is opened
Then each line shows description, quantity, unit price and line total in saved order, then subtotal, discount (only if above 0) and total, as `PKR 12,500`.

AC-5 Saved prices only
Given a quotation whose hotel rate changed after it was saved
When its PDF is opened
Then the amounts are the saved ones, the same as `GET /admin/quotations/:id`.

AC-6 No internal data
Given any role, including `super_admin`
When the PDF is made
Then it never contains unit cost, cost total, margin, vendor names, lead notes or the lead's phone and email.

AC-7 Notes and terms
Given a quotation with `notes`
When its PDF is opened
Then the notes appear under "Notes", followed by the standard terms (see Standard terms); without notes, only the terms.

AC-8 Status label
Given a `draft`, `expired`, `accepted` or `rejected` quotation
When its PDF is opened
Then the shown status (M4-04 AC-5) is printed near the number (Q4 A); a `sent` one prints no label.

AC-9 Dates in words
Given any date on the PDF
When it is printed
Then it reads like `May 12th, 2026` in Pakistan time, through the one date helper.

## Affected modules

- `src/quotations/`: new PDF route and a pure view builder (quotation in, printable text out).
- New `src/pdf/quotation.template.ts`: layout only (view in, PDF bytes out). `src/common/format/`: new `formatPkr` helper.
- New `src/common/company/company.constants.ts` (details and terms below) and `assets/logo.png`. New dependency `pdfkit` (Q1). No migration.

## API contract

| Method and path (operation)                                | Request | Responses                           |
| ---------------------------------------------------------- | ------- | ----------------------------------- |
| `GET /api/v1/admin/quotations/:id/pdf` (`getQuotationPdf`) | none    | `200` PDF file, `401`, `403`, `404` |

- `Content-Disposition: attachment; filename="QT-2026-0001.pdf"`. Swagger marks the `200` as a binary `application/pdf` body.
- `openapi.json` gains one operation; no JSON shapes change.

## Data and transaction behavior

- Read only: the quotation, its lines and its lead's name. Archived quotations stay `404` as on the detail route.
- No transaction, no write, no counter: the number already exists (M4-03).

## Authorization behavior

Same as reading the quotation (`quotations:read`).

| Role                                             | Download                                           |
| ------------------------------------------------ | -------------------------------------------------- |
| `super_admin`, `admin`, `operations`, `accounts` | every quotation                                    |
| `sales`                                          | quotations of leads assigned to them; others `404` |
| `customer` / guest                               | `403` / `401`                                      |

## Error behavior

All errors in the single JSON error shape (not a PDF).

| Case                                    | Status | Message                |
| --------------------------------------- | ------ | ---------------------- |
| Bad id, missing, archived, not caller's | `404`  | `Quotation not found`  |
| PDF could not be built                  | `500`  | `Something went wrong` |

## Observability behavior

Each download logs the quotation id, number and actor id at `log` level; no names, phones or prices. A build failure logs the error at `error` level.

## Assumptions

- The issue date is `sentAt` when sent, else today (Pakistan date).
- A line's description is its saved snapshot (hotel, room type, vehicle or trip name); no vendor name is added.
- Tests read the PDF text with the same library's text output, or check the view builder; no PDF reader dependency.

## Company details (Q2 A)

One constants file, the only place to change them; M4-07 WhatsApp text and M6 receipts reuse it.

| Field    | Value                                                                              |
| -------- | ---------------------------------------------------------------------------------- |
| Name     | Turaco Ventures                                                                    |
| Phone    | +92 330 5978097                                                                    |
| WhatsApp | +92 305 3554532                                                                    |
| Email    | turacoventures@gmail.com                                                           |
| Address  | D17, Sir Syed Street, Iqbal Boulevard, Sector D, DHA Phase II, Islamabad, Pakistan |

## Standard terms (Q3 A)

Kept in the same constants file, taken from `Terms Online & print.docx.pdf`. Only the paragraphs about price and booking go on a quote; conduct rules stay on the signed form at the start of the trip.

1. Prices are valid until the date shown; after it they may change.
2. The host may cancel the trip for any reason; registered members then get a full refund (item 4).
3. Bad weather, road closures or traffic jams may change the schedule (item 5).
4. Turaco Ventures is not responsible for theft, loss or damage of personal belongings, or for accidents (items 6 and 8).
5. Cancellation by the member: 7 days or more before the trip 10% is kept; 3 days or more 30%; 48 hours or less 50%; 24 hours or less 100% (item 11).
6. Full terms are signed at the start of the trip.

## Decisions (owner, December 1st, 2026)

- Q1 A: `pdfkit` is the PDF library (new dependency, approved).
- Q2 A: company details and the logo (`assets/logo.png`, copied from the web's `public/brand/logo.png`) live in one constants file.
- Q3 A: fixed standard terms in code, as above.
- Q4 A: every status can be downloaded, with the shown status printed (AC-8).

## Test evidence

| AC    | Level | File                                         | Test name                                   |
| ----- | ----- | -------------------------------------------- | ------------------------------------------- |
| AC-1  | e2e   | `test/quotations-pdf.e2e-spec.ts`            | `downloads a PDF named by the number`       |
| AC-2  | unit  | `src/quotations/quotation-pdf.logic.spec.ts` | `header has branding, number, issue date`   |
| AC-3  | unit  | `src/quotations/quotation-pdf.logic.spec.ts` | `customer block and validity in words`      |
| AC-4  | unit  | `src/quotations/quotation-pdf.logic.spec.ts` | `lines and totals as PKR; no zero discount` |
| AC-5  | e2e   | `test/quotations-pdf.e2e-spec.ts`            | `rate change after save: PDF keeps totals`  |
| AC-6  | unit  | `src/quotations/quotation-pdf.logic.spec.ts` | `no cost, margin, vendor or contact data`   |
| AC-7  | unit  | `src/quotations/quotation-pdf.logic.spec.ts` | `notes then standard terms`                 |
| AC-8  | unit  | `src/quotations/quotation-pdf.logic.spec.ts` | `shown status printed`                      |
| AC-9  | unit  | `src/common/format/format-pkr.logic.spec.ts` | `PKR 12,500`; dates via `formatDate`        |
| roles | e2e   | `test/quotations-pdf.e2e-spec.ts`            | `each role allowed or forbidden`            |
