# M4-06 Share link and public quote

Status: implemented
Repo: api
Related spec: API `M4-03-quotation-crud-and-preview`, `M4-04-quotation-numbering-and-status`, `M4-05-quotation-pdf`; web `M4-04-quotation-sharing`, `M4-06-public-quote-page` (`/q/[token]`)
Drafted: December 2nd, 2026
Approved: December 2nd, 2026 (owner)
Implemented: December 2nd, 2026
Notes: `docs/specs/M4/m4-06-share-link-and-public-quote.notes.md` (owner Q&A)

## Goal

Staff create a secret link to a saved quotation and send it to the customer. Anyone with the link sees a read-only quote page with the same customer-facing content as the PDF; staff can replace the link to stop the old one working.

## Non-goals

- No WhatsApp text (M4-07), no emailing the link, no customer `/me` quotes (M5).
- No accepting or rejecting from the public page; no "viewed" tracking. Sharing does not change the status (M4-04).

## Acceptance criteria

AC-1 Create a link
Given a quotation the caller can change, with no link yet
When they call the share-link route
Then the answer is `201` with `shareUrl` like `https://<web>/q/<token>`, and the detail now shows the same `shareUrl`.

AC-2 Token is secret
Given any new link
When its token is made
Then it is 43 random URL-safe characters (32 random bytes), different every time, and unique in the database.

AC-3 Rotate revokes the old link
Given a quotation that already has a link
When staff call the share-link route again
Then a new link is returned, and the old token answers `404` on the public route.

AC-4 Public quote
Given a valid token
When anyone calls the public route, without signing in
Then it answers `200` with the number, shown status, type, issue date, customer name, travel start, validity, lines, subtotal, discount, total, notes and the standard terms.

AC-5 Saved prices only
Given a quotation whose hotel rate changed after it was saved
When its public quote is read
Then the amounts equal the saved ones (same as the PDF and `GET /admin/quotations/:id`).

AC-6 No internal data
Given any quotation
When its public quote is read
Then it never contains unit cost, cost total, margin, vendor names, lead id or notes, the lead's phone or email, or staff names.

AC-7 Unknown or archived
Given a token that never existed, was replaced, or belongs to an archived quotation
When the public route is called
Then it answers `404` `Quote not found`, the same message in every case.

AC-8 Every status can be shared (Q2)
Given a `draft`, `sent`, `expired`, `accepted` or `rejected` quotation
When a link is created and read
Then it works, and the public `status` is the shown status (M4-04), so the page can show "Expired".

AC-9 Not cached
Given any public quote answer
When it is sent
Then it carries `Cache-Control: no-store`, so a replaced link is not served from a cache.

## Affected modules

- `src/quotations/`: share-link route (admin), `shareUrl` on the detail, a pure public-view builder (shares the PDF's content rules).
- New public controller `GET /public/quotes/:token` (throttled like other public routes).
- Prisma `Quotation`: new `shareToken`. Migration `m4_06_quotation_share_token`.

## API contract

| Method and path (operation)                                                 | Request | Responses                                        |
| --------------------------------------------------------------------------- | ------- | ------------------------------------------------ |
| `POST /api/v1/admin/quotations/:id/share-link` (`createQuotationShareLink`) | none    | `201` `{ shareUrl }`, `400`, `401`, `403`, `404` |
| `GET /api/v1/public/quotes/:token` (`getPublicQuote`)                       | none    | `200` public quote, `404`, `429`                 |

- Quotation detail gains `shareUrl` (string or `null`); list rows do not.
- Public quote: `number`, `status`, `type`, `issuedOn` (`YYYY-MM-DD`), `customerName`, `travelStartDate`, `validUntil`, `items[]` (`description`, `quantity`, `unitPrice`, `lineTotal`), `subtotal`, `discount`, `total`, `notes`, `terms[]`. Amounts are whole PKR numbers; the web formats them.

## Data and transaction behavior

- New nullable column `quotation.share_token`, unique. Migration `m4_06_quotation_share_token`: additive, existing quotations get `null` (no link).
- Creating or rotating is one update of that column; two calls at once both succeed, and only the last link works.
- The public read uses the token only, ignores archived quotations, and never writes.

## Authorization behavior

| Role                                 | Create or rotate (`quotations:update`)  | Public quote |
| ------------------------------------ | --------------------------------------- | ------------ |
| `super_admin`, `admin`               | every quotation                         | anyone       |
| `sales`                              | quotations of their leads; others `404` | anyone       |
| `operations`, `accounts`, `customer` | `403`                                   | anyone       |
| guest                                | `401`                                   | anyone       |

## Error behavior

| Case                                        | Status | Message                         |
| ------------------------------------------- | ------ | ------------------------------- |
| `id` not a UUID                             | `400`  | the standard validation message |
| Quotation missing, archived, not caller's   | `404`  | `Quotation not found`           |
| Token unknown, replaced, archived quotation | `404`  | `Quote not found` (AC-7)        |
| Over the public limit                       | `429`  | the standard throttle message   |

## Observability behavior

Creating or rotating logs the quotation id, number and actor id at `log` level. A public `404` logs nothing extra. Tokens, names and prices are never logged.

## Assumptions

- The link is `WEB_URL` + `/q/<token>`; the token is stored as is (Q1 A).
- Issue date as the PDF: `sentAt`, else today (Pakistan date). Company details stay on the web page; terms come from the API.
- The public route uses the default limit (60 per minute per IP); a 32-byte token cannot be guessed at that speed.

## Decisions (owner, December 2nd, 2026)

- Q1 A: the token is stored as is, so the detail shows `shareUrl` any time (AC-1).
- Q2 A: every status can get a link; the public status is the shown status (AC-8).
- Q3 A: creating a new link is the only way to revoke the old one; no delete route (AC-3).
- Q4 A: the link keeps working after `validUntil` and shows `expired` (AC-8).

## Implementation notes

- The share route has its own `quotation-share.controller.ts` (the main controller is at its size limit); the public route is `src/public/quotes/`.
- A token that is not 43 URL-safe characters is `404` without a database lookup.
- Migration `20261202003000_m4_06_quotation_share_token`: SQL made with `prisma migrate diff`, because `migrate dev` refuses a non-interactive terminal.

## Test evidence

Red (tests before the code): unit 1 file failed (logic module missing); e2e 11 failed: the routes answered `404 Cannot POST`, the detail had no `shareUrl`, the route audit missed the new path.

Green (after the code): unit 55 files, 857 tests passing. Full e2e 44 files, 448 of 448. Lint, format check and typecheck clean; `openapi:export` adds `createQuotationShareLink`, `getPublicQuote` and `shareUrl`.

| AC    | Level | File                                        | Test name                                 |
| ----- | ----- | ------------------------------------------- | ----------------------------------------- |
| AC-1  | e2e   | `test/quotations-share.e2e-spec.ts`         | `creates a link shown on the detail`      |
| AC-2  | e2e   | `test/quotations-share.e2e-spec.ts`         | `token is 43 URL-safe characters, unique` |
| AC-3  | e2e   | `test/quotations-share.e2e-spec.ts`         | `rotating makes the old link 404`         |
| AC-4  | unit  | `src/quotations/public-quote.logic.spec.ts` | `public view has customer-facing fields`  |
| AC-4  | e2e   | `test/public-quotes.e2e-spec.ts`            | `reads a quote without signing in`        |
| AC-5  | e2e   | `test/public-quotes.e2e-spec.ts`            | `rate change after save: saved amounts`   |
| AC-6  | unit  | `src/quotations/public-quote.logic.spec.ts` | `no cost, margin, vendor or contact data` |
| AC-7  | e2e   | `test/public-quotes.e2e-spec.ts`            | `unknown, replaced, archived: same 404`   |
| AC-8  | e2e   | `test/public-quotes.e2e-spec.ts`            | `every status shareable; expired shown`   |
| AC-9  | e2e   | `test/public-quotes.e2e-spec.ts`            | `answer is not cached`                    |
| roles | e2e   | `test/quotations-share.e2e-spec.ts`         | `each role allowed or forbidden`          |
