# M5-01 Customer quotes (`/me/quotes`)

Status: implemented
Repo: api
Related spec: API `M4-04-quotation-numbering-and-status`, `M4-05-quotation-pdf`, `M4-06-share-link-and-public-quote`, `M5-06-link-earlier-leads-to-account`; web M5 customer account
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Implemented: December 3rd, 2026
Notes: `docs/specs/M5/m5-01-me-quotes.notes.md` (owner Q&A)

## Goal

A signed-in customer sees the quotations sent to them, opens one, and (Q1) downloads its PDF. They only ever see their own, with the same customer-facing content as the public quote page.

## Non-goals

- No accepting or rejecting from the account; staff still record the answer (M4-04).
- No share link in the answer, and no staff-only data (cost, margin, vendors, notes from staff).

## Acceptance criteria

AC-1 Own quotes only
Given customers Ayesha and Bilal, each with linked quotations
When Ayesha calls the list
Then she gets only her own; Bilal's quotation id on the detail route answers `404`.

AC-2 No drafts, no archived
Given Ayesha has a `draft`, a `sent` and an archived quotation
When she calls the list or the detail
Then only the `sent` one is there; the others answer `404` on the detail route.

AC-3 List shape and order
Given several sent quotations
When the list is called
Then rows have `id`, `number`, `status` (shown status, so `expired` appears), `type`, `issuedOn`, `travelStartDate`, `validUntil`, `total`, newest issued first, paginated.

AC-4 Detail matches the public quote
Given one of her quotations
When she opens the detail
Then it has `id` plus the public quote fields of M4-06 AC-4, with the saved amounts (M4-06 AC-5).

AC-5 No internal data
Given any quotation
When the list or detail is read
Then it never has unit cost, cost total, margin, vendor names, lead id, share token or staff names (as M4-06 AC-6).

AC-6 PDF download (Q1)
Given one of her quotations
When she calls the PDF route
Then she gets the same PDF staff download (M4-05), as `application/pdf`; another customer's id answers `404`.

## Affected modules

- `src/quotations/`: a customer controller for `/me/quotes`, reusing the public view and the PDF renderer.
- `src/auth/permissions.ts`: none; `quotations:read:own` exists.

## API contract

| Method and path (operation)                            | Request            | Responses                               |
| ------------------------------------------------------ | ------------------ | --------------------------------------- |
| `GET /api/v1/me/quotes` (`listMyQuotes`)               | `page`, `pageSize` | `200` `{ data, meta }`, `401`, `403`    |
| `GET /api/v1/me/quotes/:id` (`getMyQuote`)             | none               | `200` quote, `400`, `401`, `403`, `404` |
| `GET /api/v1/me/quotes/:id/pdf` (`getMyQuotePdf`) (Q1) | none               | `200` PDF, `400`, `401`, `403`, `404`   |

`pageSize` defaults to 20, at most 50.

## Data and transaction behavior

- Read only; no migration. A quotation is the customer's when `quotation.user_id` is their id (set by M5-06 or when the lead is linked).
- Every query filters by the session user's id; no id from the client.

## Authorization behavior

| Role           | `/me/quotes` (`quotations:read:own`)  |
| -------------- | ------------------------------------- |
| `customer`     | own quotations only                   |
| any staff role | `403` (staff use `/admin/quotations`) |
| guest          | `401`                                 |

## Error behavior

| Case                                   | Status | Message                                |
| -------------------------------------- | ------ | -------------------------------------- |
| `id` not a UUID                        | `400`  | the standard validation message        |
| Not theirs, draft, archived or missing | `404`  | `Quote not found` (same in every case) |

## Observability behavior

Nothing extra is logged for reads. A PDF failure logs the quotation id at `error` level, never names or prices.

## Decisions (owner, December 3rd, 2026)

- Q1 A: customers download their quote PDF (AC-6).

## Implementation notes

- The share link and `/me/quotes` share one list of customer-facing columns (`public-quote.select.ts`), so they cannot drift apart.
- The PDF reuses the M4-05 renderer; a customer miss answers `Quote not found`.
- A new shared `PageQueryDto` (`page`, `pageSize`) serves every `/me` list in M5.

## Test evidence

Red (tests before the code): HTTP 7 failed: the routes answered `404 Cannot GET`.

Green (after the code): full run, unit 65 files, 923 tests; HTTP 54 files, 535 of 535. Lint, format check and typecheck clean; `openapi:export` only adds paths and schemas (none changed).

| AC    | Level | File                         | Test name                                |
| ----- | ----- | ---------------------------- | ---------------------------------------- |
| AC-1  | e2e   | `test/me-quotes.e2e-spec.ts` | `two customers never see each other's`   |
| AC-2  | e2e   | `test/me-quotes.e2e-spec.ts` | `drafts and archived are hidden`         |
| AC-3  | e2e   | `test/me-quotes.e2e-spec.ts` | `list rows, shown status, newest first`  |
| AC-4  | e2e   | `test/me-quotes.e2e-spec.ts` | `detail equals the public quote fields`  |
| AC-5  | e2e   | `test/me-quotes.e2e-spec.ts` | `no cost, margin, token or staff data`   |
| AC-6  | e2e   | `test/me-quotes.e2e-spec.ts` | `downloads own PDF, other's 404`         |
| roles | e2e   | `test/me-quotes.e2e-spec.ts` | `customer allowed, staff 403, guest 401` |
