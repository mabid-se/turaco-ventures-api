# M3-01b Vendor bank accounts

Status: implemented
Repo: api
Related spec: API `M3-01-vendors-crud` (must be implemented first); M6 expenses (may later point to the account a payment went to); web M3 vendors admin page (not written yet)
Drafted: November 15th, 2026 (split out of M3-01 at the owner's request)
Approved: November 15th, 2026 (owner asked for implementation with Prompt B)
Implemented: November 16th, 2026
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Let staff record where each vendor is paid. A vendor can have several bank accounts or mobile wallets (JazzCash, Easypaisa), each stored as one row in its own table. Accounts and the super admin can change the list. Operations can read it, so they can pay on a trip. Sales cannot see it.

## Non-goals

- No payments to vendors and no record of what was paid (M6 expenses).
- No separate "kind" field for wallets. A wallet is a row with `bankName` "JazzCash" (owner, November 15th, 2026).
- No "primary account" flag. The first account in the list is the default.
- No bank accounts inside the vendor detail (`GET /admin/vendors/:id`) or in any public endpoint.
- No checking of IBANs or account numbers with a bank.
- No audit log table entries (M7). This slice writes one log line per change instead.

## Acceptance criteria

- AC-1 Given an active vendor with three active bank accounts and one archived one, when a `super_admin`, `operations` or `accounts` user calls `GET /admin/vendors/:id/bank-accounts`, then the response is `200` with `data` holding the three active accounts in their saved order. A vendor with no accounts returns `data: []`.
- AC-2 Given a vendor with accounts A and B, when a `super_admin` or `accounts` user calls `PUT /admin/vendors/:id/bank-accounts` with `[B (changed), C (no id)]`, then the response is `200` with `[B, C]` in that order. B keeps its id and has the new values. C is added with a new id. A is archived, not deleted. Sending an empty list archives every active account.
- AC-3 Given a `PUT` body, then text is trimmed and empty optional text becomes `null`. `accountNumber` has spaces and dashes removed and is upper-cased before it is checked and saved, so `PK36 MEZN 0001 2345 6789 0123` is saved as `PK36MEZN0001234567890123` and a JazzCash number `0300 1234567` is saved as `03001234567`.
- AC-4 Given an invalid `PUT` body, then the response is `400` with field errors and **nothing changes**. Invalid means: `bankAccounts` missing or more than 10 rows; `bankName`, `accountTitle` or `accountNumber` missing or empty; text longer than its limit; an `accountNumber` that, after cleaning, is not 6 to 34 letters or digits; an `id` that is not an active account of this vendor; or the same cleaned account number twice in one list.
- AC-5 Given an unknown or archived vendor id, when either route is called, then the response is `404 Vendor not found`. A `:id` that is not a UUID is `400`. Archiving a vendor (M3-01) leaves its bank account rows in the database untouched.
- AC-6 Given each of the five roles, when they call the two routes, then `GET` is allowed for `super_admin`, `operations` and `accounts`, and `PUT` is allowed for `super_admin` and `accounts`. Every other role and route pair is `403`, and a signed-out caller gets `401` on both.
- AC-7 Given a vendor with bank accounts, when any staff member calls `GET /admin/vendors` or `GET /admin/vendors/:id`, then neither response contains bank account data.
- AC-8 Given a `PUT`, then the API writes one log line with the vendor id, the acting user id and the counts of updated, added and archived rows. No log line contains a bank name, account title or account number.

## Affected modules

- `src/vendors/` (module from M3-01):
  - `admin-vendor-bank-accounts.controller.ts` (new): the two routes, thin. A second controller keeps each controller under 150 lines.
  - `vendor-bank-accounts.service.ts` (new): read and replace the list
  - `vendor-bank-accounts.logic.ts` + `.spec.ts` (new, pure): clean an account number; find duplicate numbers in the list; split the sent list into "update", "add" and "archive" against the saved rows; build the counts for the log line
  - `vendor.mapper.ts`: one more mapper function for a bank account row
  - `dto/`: `ReplaceVendorBankAccountsDto`, `VendorBankAccountInputDto`, `VendorBankAccountDto`, `VendorBankAccountListResponseDto`
  - `vendors.module.ts`: register the new controller and service
- `src/auth/permissions.ts` (outside the module, needed for the access rule the owner approved on November 15th, 2026): add `vendor-bank-accounts:read` (`super_admin`, `operations`, `accounts`) and `vendor-bank-accounts:update` (`super_admin`, `accounts`), with tests in `permissions.spec.ts`.
- `docs/reference/roles-and-permissions.md`: one row for "Vendor bank accounts".
- `prisma/schema.prisma` + migration `m3_01b_vendor_bank_accounts` (see Migration notes).
- `test/vendor-bank-accounts.e2e-spec.ts` (new). The route audit in `test/route-permissions.e2e-spec.ts` picks up the two routes automatically (its expected route list gains the two entries).
- `test/factories/vendor.factory.ts`: a `createVendorBankAccount` helper next to `createVendor`.
- `openapi.json`: regenerated (one new path, two operations).
- No new dependency.

## API contract

All paths are under `/api/v1`. Tag `Admin Vendors`. Errors use the standard shape `{ statusCode, message, errors }`.

### `GET /admin/vendors/:id/bank-accounts` (operationId `listVendorBankAccounts`, `vendor-bank-accounts:read`)

`200`:

```json
{
  "data": [
    {
      "id": "uuid",
      "bankName": "Meezan Bank",
      "accountNumber": "PK36MEZN0001234567890123",
      "accountTitle": "Karim Baig",
      "branch": "Skardu Main",
      "notes": null
    },
    {
      "id": "uuid",
      "bankName": "JazzCash",
      "accountNumber": "03001234567",
      "accountTitle": "Karim Baig",
      "branch": null,
      "notes": null
    }
  ]
}
```

The first account is the default one. The list is short (10 at most), so it has no pagination. Errors: `400`, `401`, `403`, `404`.

### `PUT /admin/vendors/:id/bank-accounts` (operationId `replaceVendorBankAccounts`, `vendor-bank-accounts:update`)

```json
{
  "bankAccounts": [
    {
      "id": "uuid",
      "bankName": "Meezan Bank",
      "accountNumber": "PK36 MEZN 0001 2345 6789 0123",
      "accountTitle": "Karim Baig",
      "branch": "Skardu Main",
      "notes": null
    },
    { "bankName": "JazzCash", "accountNumber": "0300 1234567", "accountTitle": "Karim Baig" }
  ]
}
```

| Field           | Rules                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `bankAccounts`  | required array, 0 to 10 rows; order = display order                                                                            |
| `id`            | optional; an existing active account of this vendor                                                                            |
| `bankName`      | required, trimmed, 1 to 100 characters; a bank or a wallet ("Meezan Bank", "JazzCash")                                         |
| `accountNumber` | required; spaces and dashes removed, upper case; then 6 to 34 letters or digits (account number, IBAN or wallet mobile number) |
| `accountTitle`  | required, trimmed, 1 to 120 characters; the name on the account                                                                |
| `branch`        | optional, trimmed, up to 100 characters                                                                                        |
| `notes`         | optional, trimmed, up to 500 characters                                                                                        |

"PUT" means "here is the whole list". The API makes the saved list match it, which is the same pattern M3 uses for images and attractions.

`200`: the same shape as the `GET`. Errors: `400`, `401`, `403`, `404`.

## Data and transaction behavior

- New table `vendor_bank_account`: `id` (uuid), `vendor_id` (foreign key to `vendor.id`, `ON DELETE RESTRICT`), `bank_name`, `account_number` (cleaned), `account_title`, `branch` (nullable), `notes` (nullable), `sort_order`, `created_at`, `updated_at`, `deleted_at` (nullable). Index on `(vendor_id, deleted_at)`.
- Read: active rows of the vendor (`deleted_at IS NULL`), ordered by `sort_order`, then `created_at`.
- Replace runs in one transaction, so either everything is saved or nothing is. In that transaction the API:
  1. checks that the vendor exists and is active (`404` if not);
  2. loads the vendor's active accounts and checks every sent `id` against them (`400` if one does not match);
  3. updates the rows sent with an `id`;
  4. adds the rows sent without one;
  5. archives (sets `deleted_at` on) the active rows left out;
  6. sets `sort_order` from the list position.
- Ids stay the same when a row is edited, so M6 can point to "the account we paid" later.
- The duplicate check (same cleaned number twice) applies only within the list being sent. Two different vendors may list the same account, for example one owner's businesses recorded as separate vendors.
- No hard deletes and no sequence numbers.

## Authorization behavior

| Route                       | Permission                    | Allowed                                 | 403                               |
| --------------------------- | ----------------------------- | --------------------------------------- | --------------------------------- |
| `GET .../:id/bank-accounts` | `vendor-bank-accounts:read`   | `super_admin`, `operations`, `accounts` | `sales`, `customer`               |
| `PUT .../:id/bank-accounts` | `vendor-bank-accounts:update` | `super_admin`, `accounts`               | `operations`, `sales`, `customer` |

- Signed out: `401` on both. A deactivated session gets `401 Your account is deactivated` (from M2-02).
- Why bank accounts have their own permission: changing where money is sent is a fraud risk. So only the people who pay (accounts) and the owner can change it. Operations can read it to pay on a trip. Sales never pay vendors and cannot see it. The owner approved this table on November 15th, 2026.
- Bank accounts are on their own routes rather than inside the vendor detail. That way the guard alone decides who sees them, and the vendor detail has the same shape for every staff role.
- The acting user for log lines comes from `@CurrentUser()`, never from the body.
- No public route reads `vendor_bank_account`.

## Error behavior

| Status | Message                                                                       | When                                                                      |
| ------ | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 400    | standard validation message with field errors                                 | non-UUID `:id`, missing or too long fields, more than 10 rows, bad number |
| 400    | field `bankAccounts.0.id`: `This bank account does not belong to this vendor` | unknown id, archived id or another vendor's id                            |
| 400    | field `bankAccounts.1.accountNumber`: `This account number is listed twice`   | the same cleaned number twice in one list                                 |
| 401    | `Please sign in to continue` / `Your account is deactivated`                  | no valid session (from M2-02)                                             |
| 403    | `You do not have permission to do this`                                       | role without the permission                                               |
| 404    | `Vendor not found`                                                            | unknown or archived vendor id                                             |
| 429    | `Too many requests`                                                           | default throttle (60 per minute per IP per route)                         |

## Observability behavior

- The request log keeps its one line per request with the request id.
- One `log` line per `PUT`: `Vendor bank accounts replaced vendorId=<uuid> updated=<n> added=<n> archived=<n> by=<uuid>`.
- Never logged: bank name, account number, account title, branch or notes.
- No audit log table entry yet. Bank account changes should be on the M7-01 audit list, because they change where money goes.

## Migration notes

- Name: `m3_01b_vendor_bank_accounts`.
- Adds: table `vendor_bank_account` with its foreign key and index.
- Impact: no data change. Nothing is dropped or renamed. It only adds an empty table, so it is quick and safe on the Neon production database with `prisma migrate deploy`.
- Prisma: `VendorBankAccount` model, and `Vendor.bankAccounts VendorBankAccount[]`.

## Owner answers (November 15th, 2026)

1. Vendors usually have several bank accounts; staff may add several.
2. Bank accounts live in their own table, one row per account.
3. Mobile wallets use the same fields: bank name ("JazzCash"), account number (the wallet mobile number) and account name.
4. Access: read by super admin, operations and accounts; change by super admin and accounts.

## Assumptions

- At most 10 accounts per vendor is plenty.
- The first account in the list is the default one.

## Open questions

None.

## Test evidence

Implementation note: field paths use the shared dotted form from
`src/common/validation` (`bankAccounts.0.id`), not the `bankAccounts[n].id` shorthand
in the error table, so this endpoint's errors look like every other endpoint's.

Red run, before any production code:

- `npx vitest run src/vendors/vendor-bank-accounts.logic.spec.ts src/auth/permissions.spec.ts`
  → `Test Files 2 failed (2) | Tests 6 failed | 291 passed (297)`. The logic spec could
  not load (the module did not exist yet) and the five `vendor-bank-accounts` cells in
  the permission matrix were missing.
- `npm run test:e2e -- test/vendor-bank-accounts.e2e-spec.ts` with the two routes
  temporarily disabled → `Tests 7 failed | 1 passed (8)`. Every HTTP test failed on the
  absent routes; AC-7 (vendor list and detail carry no bank data) already passed.

Green run, after the migration, logic, DTOs, service and controller:

- `npx vitest run src/vendors/vendor-bank-accounts.logic.spec.ts src/auth/permissions.spec.ts`
  → `Test Files 2 passed (2) | Tests 311 passed (311)`; the whole unit suite is
  `29 files, 555 passed`.
- `npm run test:e2e -- test/vendor-bank-accounts.e2e-spec.ts` → `Tests 8 passed (8)`.
- `npm run test:e2e` (whole suite) → `23 files, 276 passed`.
- `npm run lint`, `npm run format:check` and `npm run typecheck` clean;
  `npm run openapi:export` regenerated `openapi.json` (one new path, two operations,
  four schemas).

| AC   | Level | File                                             | Test name                                                                              |
| ---- | ----- | ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| AC-3 | unit  | `src/vendors/vendor-bank-accounts.logic.spec.ts` | cleans account numbers (IBAN with spaces, wallet number, dashes, lower case)           |
| AC-4 | unit  | `src/vendors/vendor-bank-accounts.logic.spec.ts` | finds duplicate cleaned numbers; refuses ids that are not the vendor's active accounts |
| AC-2 | unit  | `src/vendors/vendor-bank-accounts.logic.spec.ts` | splits the list into update, add and archive, with sort order from position            |
| AC-6 | unit  | `src/auth/permissions.spec.ts`                   | vendor-bank-accounts keys hold the right roles                                         |
| AC-1 | e2e   | `test/vendor-bank-accounts.e2e-spec.ts`          | lists active accounts in saved order; empty list for a vendor without accounts         |
| AC-2 | e2e   | `test/vendor-bank-accounts.e2e-spec.ts`          | replace keeps B's id, adds C, archives A; empty list archives all                      |
| AC-3 | e2e   | `test/vendor-bank-accounts.e2e-spec.ts`          | saves trimmed text and cleaned numbers for a bank and a JazzCash row                   |
| AC-4 | e2e   | `test/vendor-bank-accounts.e2e-spec.ts`          | 400 with field errors and no change for each invalid case                              |
| AC-5 | e2e   | `test/vendor-bank-accounts.e2e-spec.ts`          | 404 for unknown or archived vendor; 400 for non-UUID; archive leaves accounts in place |
| AC-6 | e2e   | `test/vendor-bank-accounts.e2e-spec.ts`          | each role allowed or forbidden on both routes; 401 signed out                          |
| AC-7 | e2e   | `test/vendor-bank-accounts.e2e-spec.ts`          | vendor list and detail contain no bank account data                                    |
| AC-8 | e2e   | `test/vendor-bank-accounts.e2e-spec.ts`          | log line has ids and counts only, no bank name, account number or title                |
