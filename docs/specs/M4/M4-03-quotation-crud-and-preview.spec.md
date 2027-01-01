# M4-03 Quotation CRUD, preview and duplicate

Status: implemented
Repo: api
Related spec: API `M4-02-pricing-logic` (prices every line), `M4-01-manual-leads-and-filters` (lead archive question left for this slice); web `M4-03-quotation-builder` (next)
Drafted: December 1st, 2026
Approved: December 1st, 2026 (owner)
Implemented: December 1st, 2026
Notes: `docs/specs/M4/m4-03-quotation-crud-and-preview.notes.md` (owner Q&A)

## Goal

Staff build a quotation from a lead, see live totals while they edit, save it, change it while it is a draft, and copy it into a new draft. The server prices every line with M4-02; the browser never sends a total.

## Non-goals

- No status changes or automatic `expired` (M4-04); no PDF, share link, public quote or WhatsApp text (M4-05 to M4-07).
- No archive route for quotations; an unwanted draft stays as history.

## Acceptance criteria

AC-1 Create from a lead
Given a lead `sales` can see, with lines for a hotel, a vehicle, a trip and an extra
When they create a quotation
Then it is saved as `draft` with its number (Q1 A), priced lines, subtotal, discount and total; the answer is `201` with the detail.

AC-2 Preview saves nothing
Given the same body as AC-1
When it is sent to preview
Then the answer has the same lines and totals as AC-1 would, and no quotation, number or lead change is saved.

AC-3 Snapshot
Given a saved quotation
When the hotel rate it used is changed or archived in M3
Then reading the quotation still shows the old name, unit price and totals.

AC-4 Lead moves to quoted
Given a lead in `new` or `in_discussion`
When its first or any later quotation is created
Then the lead becomes `quoted` with a history note; a lead in any other status keeps it. Each create adds the note `Quotation QT-2026-0001 created`.

AC-5 Change a draft
Given a `draft` quotation
When staff send any of type, level, travel start date, validity, discount, notes or items
Then sent items replace the old list, every line is priced again, totals are recalculated. A quotation that is not `draft` answers `409` and nothing changes.

AC-6 Duplicate
Given any quotation staff can see
When they duplicate it
Then a new `draft` with its own number, the same lead, lines and prices (Q2 A) is created; the original is unchanged.

AC-7 List and read
Given quotations on several leads
When staff list them (newest first, 20 per page, filters as the API contract) or read one
Then each row shows number, lead number and name, type, level, status, total, validity and created date.

AC-8 Sales see only their leads' quotations
Given a quotation on a lead assigned to someone else
When `sales` lists, reads, previews against, changes or duplicates it
Then it is missing from the list and every other call answers `404`.

AC-9 Cost and margin for the owner only
Given a quotation whose lines have costs
When `super_admin` reads or previews it
Then `costTotal`, `margin` and each line's `unitCost` are present; for every other role the keys are absent.

AC-10 Archived and unknown choices refused
Given a line with an archived or unknown trip, departure, room type or vehicle, or a departure of another trip
When it is previewed, created or changed
Then the answer is `400` on that line's field.

## Affected modules

- New `src/quotations/` module: admin controller, service, DTOs, a mapper and a pure `quotations.logic.ts`; reuses `pricing.ts`.
- `src/auth/permissions.ts`: new key `quotations:read:all`. Leads: status and history notes on create (AC-4).
- Prisma: new `quotation`, `quotation_item` and `quotation_number_counter` tables; migration `m4_03_quotations`.

## API contract

All under `/api/v1/admin/quotations`. Detail = the quotation, its lead (id, number, name, phone), creator and lines.

| Method and path (operation)                  | Request                                                                                     | Responses           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------- |
| `GET /` (`listQuotations`)                   | `page`, `pageSize` (max 50), `leadId`, `status`, `type`, `level`, `q` (number or name)      | `200` page of rows  |
| `POST /preview` (`previewQuotation`)         | same body as create                                                                         | `200` priced result |
| `POST /` (`createQuotation`)                 | `leadId`, `type`, `level`, `travelStartDate?`, `validUntil?`, `discount`, `notes?`, `items` | `201` detail        |
| `GET /:id` (`getQuotation`)                  | none                                                                                        | `200` detail        |
| `PATCH /:id` (`updateQuotation`)             | any create field except `leadId`                                                            | `200` detail        |
| `POST /:id/duplicate` (`duplicateQuotation`) | none                                                                                        | `201` new detail    |

- `status`, `type` and `level` take several values and an exclude form, like the M2-13 lead filters.
- Items (1 to 50): `hotel` (`roomTypeId`, `rooms`, `nights`), `vehicle` (`vehicleId`, `vehicles`, `days`), `trip` (`tripId`, `departureId?`, `adults`, `children`, `childUnitPrice?`), `extra` (`description`, `quantity`, `unitPrice`). Any line may send `unitPrice` to replace the looked-up price.
- Each saved line returns its choices (ids, counts, staff prices), so the builder can reopen and resend a draft.

## Data and transaction behavior

- `quotation`: number (unique), lead, customer account copied from the lead, creator, type, level, status, travel start date, valid until, subtotal, discount, total, cost total, notes, timestamps. `share_token` waits for M4-06.
- `quotation_item`: kind, description, quantity, unit price, line total, unit cost, the choices of AC-10, position (order as sent; a split trip, M4-02 AC-12, is two lines).
- One transaction each: create (number, quotation, lines, lead status, notes); change (lines replaced, totals); duplicate (number, copy).
- Rates are looked up on the travel start date, else on today's Pakistan date (M4-02). Indexes on `lead_id`, `status`, `created_at`.

## Authorization behavior

| Role                     | List and read                        | Preview, create, change, duplicate | Cost and margin    |
| ------------------------ | ------------------------------------ | ---------------------------------- | ------------------ |
| `super_admin`, `admin`   | all                                  | all                                | `super_admin` only |
| `sales`                  | quotations of leads assigned to them | same (AC-8)                        | no                 |
| `operations`, `accounts` | all (`quotations:read:all`)          | `403`                              | no                 |
| `customer` / guest       | `403` / `401`                        | `403` / `401`                      | no                 |

## Error behavior

All in the single error shape; `400` is `Validation failed` with `errors`.

| Case                                                 | Status | Field and message                               |
| ---------------------------------------------------- | ------ | ----------------------------------------------- |
| Lead missing, archived or not the caller's (`sales`) | `404`  | `Lead not found`                                |
| Quotation missing or not the caller's (`sales`)      | `404`  | `Quotation not found`                           |
| Archived, unknown or mismatched choice (AC-10)       | `400`  | `items.<n>.<field>`: `Choose an active <thing>` |
| Pricing refusal (M4-02 Error behavior)               | `400`  | its field and message                           |
| `validUntil` before today                            | `400`  | `validUntil`: `Choose today or a later date`    |
| Change to a quotation that is not `draft` (AC-5)     | `409`  | `Only a draft quotation can be changed`         |

## Observability behavior

Create, change and duplicate log the quotation id, number and actor id only (no names, phones or prices). No audit log entry: that table comes in M7.

## Assumptions

- A changed draft is priced at today's rates; the snapshot is fixed once the quotation leaves `draft` (M4-04).
- Caps: rooms, nights, vehicles, days, travellers and quantity up to 1,000; prices and discount up to PKR 100,000,000.

## Decisions (owner, December 1st, 2026)

- Q1 A: every quotation gets `QT-YYYY-####` at creation (per Pakistan year, never reused); M4-04 keeps status and expiry.
- Q2 A: a duplicate keeps the original's prices until staff change its lines (AC-6).
- Q3 A: an empty `validUntil` becomes 7 days after the creation date.
- Q4 A: an archived lead keeps its quotations listed and readable; it cannot get a new one (`404` `Lead not found`).

## Implementation notes

- A change re-prices every line only when it sends `items` or `travelStartDate`; otherwise lines keep their saved prices and only the totals follow the discount, so a duplicate keeps its prices (Q2 A).
- Each saved line keeps its `choices` (the sent line); the children line of a split trip has `choices: null`, and the builder resends only lines with choices.
- A duplicate gets a fresh `validUntil` (7 days, Q3 A) and refuses an archived lead with `404 Lead not found` (Q4 A); it adds no lead note.
- Cost visibility reuses `rates:cost-price` (super_admin only); refused lines are all reported at once in `errors`.
- Migration `20261130224000_m4_03_quotations` is additive (4 enums, 3 tables, indexes).

## Test evidence

Red (tests before the code): `quotations.logic.spec.ts` failed on the missing module; `permissions.spec.ts` 5 failures for `quotations:read:all`; the three quotation e2e files `Tests 17 failed (17)` (routes answered `404`, `prisma.quotation` undefined).

Green (after the code): the three files `Tests 17 passed (17)`; with `route-permissions` and `swagger-openapi` 26 of 26. Lint, format check and typecheck clean; `openapi:export` adds the six operations.

Full run: unit 52 files, 831 tests passing. e2e 411 of 413; the 2 failures were timeouts in untouched files (`hotel-rates`, `public-trips`, slow test database). Rerun alone: `hotel-rates` passed; `public-trips` 28 of 28.

Plan:

| AC    | Level | File                                      | Test name                                   |
| ----- | ----- | ----------------------------------------- | ------------------------------------------- |
| AC-1  | e2e   | `test/quotations-create.e2e-spec.ts`      | `creates a priced draft with its number`    |
| AC-2  | e2e   | `test/quotations-create.e2e-spec.ts`      | `preview prices without saving`             |
| AC-3  | e2e   | `test/quotations-create.e2e-spec.ts`      | `later rate change keeps the snapshot`      |
| AC-4  | e2e   | `test/quotations-create.e2e-spec.ts`      | `lead moves to quoted with notes`           |
| AC-5  | e2e   | `test/quotations-edit.e2e-spec.ts`        | `draft re-priced; non-draft answers 409`    |
| AC-6  | e2e   | `test/quotations-edit.e2e-spec.ts`        | `duplicate makes a new draft`               |
| AC-7  | e2e   | `test/quotations-admin.e2e-spec.ts`       | `lists with filters and reads one`          |
| AC-8  | e2e   | `test/quotations-admin.e2e-spec.ts`       | `sales sees only their leads' quotations`   |
| AC-9  | e2e   | `test/quotations-admin.e2e-spec.ts`       | `cost and margin only for super_admin`      |
| AC-10 | e2e   | `test/quotations-create.e2e-spec.ts`      | `archived or mismatched choices answer 400` |
| all   | unit  | `src/quotations/quotations.logic.spec.ts` | `number format, lead status move, validity` |
| roles | e2e   | `test/quotations-admin.e2e-spec.ts`       | `each role allowed or forbidden per route`  |
