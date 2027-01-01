# M6-02 Expenses and categories

Status: implemented
Repo: api
Related spec: API `M6-01` (trip runs), `M6-01b` (staff on a trip run, later), `M3-07` (upload links); web M6 expense entry
Drafted: December 5th, 2026
Approved: December 5th, 2026 (owner)
Implemented: December 5th, 2026
Notes: `docs/specs/M6/m6-02-expenses-and-categories.notes.md`

## Goal

Staff record what each trip run costs (fuel, hotels, tickets), with an optional receipt photo. Accounts keep the list of expense categories.

## Non-goals

- No totals, profit or loss, reports or CSV (M6-05, M6-06).
- No audit log table; edits and archives are logged as lines until `M7-01-audit-log`.
- No moving an expense to another trip run; no deleting a category (deactivate only).

## Acceptance criteria

AC-1 Default categories
Given a fresh database
When staff list categories
Then the ten defaults from the database reference are there, active, by name ("Accommodation" to "Vehicle rent").

AC-2 Manage categories
Given accounts staff
When they add "Porter" or rename or deactivate a category
Then it is saved; a name already used, in any case, answers `409`.

AC-3 Add an expense
Given Bilal (operations) is assigned to the Hunza trip run
When they send 4500 PKR, category Fuel and method `cash`
Then it is saved with `addedBy` set to them and `spentAt` set to now when not sent.

AC-4 Only active categories
Given the category Tips is deactivated
When an expense is added or moved to Tips
Then the answer is `400`; older expenses keep Tips and still show it.

AC-5 List and filters
Given a run with expenses in several categories
When staff list them with `categoryId`, `paymentMethod`, `from` and `to`
Then only matches come back, latest `spentAt` first; archived expenses never appear.

AC-6 Operations works only on runs assigned to them (Q1)
Given Bilal is assigned to the Hunza run (until M6-01b: he created it) and Omar (operations) is not
When they list, open, add or edit its expenses
Then Bilal works on them (editing only his own) and Omar gets `403`.

AC-7 Edit window (Q2)
Given the Hunza run ends on November 1st, 2026
When Bilal edits his expense on November 2nd, then on November 3rd (Pakistan time)
Then the first is saved and the second answers `403`; accounts and `super_admin` can always edit.

AC-8 Archive
Given an expense
When accounts deletes it
Then it is archived (decision 38): gone from list and detail (`404`), still in the database.

AC-9 Receipt photo (Q4)
Given operations or accounts asks for a receipt upload link
When they upload the photo and send its address as `receiptUrl`
Then it is saved; an address outside our storage answers `400`.

AC-10 Which runs take expenses (Q3)
Given an archived trip run, or a run of any status
When an expense is added to it
Then an archived run answers `404`; any other status is allowed.

## Affected modules

- New `src/expenses/` (expenses and categories controllers, service, DTOs, `expenses.logic.ts` for the edit window and ownership).
- `src/auth/permissions.ts`: new `expense-categories:*` keys; `expenses:read:all` and `:update:all` replace the `:own` keys (as leads).
- `src/uploads/`: an `expense` folder for receipt photos (Q4).
- Prisma: new `Expense` and `ExpenseCategory` models, one enum (migration below).

## API contract

| Method and path (operation)                                            | Request                                                                     | Responses                                          |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------- |
| `GET /api/v1/admin/expense-categories` (`listExpenseCategories`)       | `active` (optional `true` or `false`)                                       | `200` `{ data }`, `401`, `403`                     |
| `POST /api/v1/admin/expense-categories` (`createExpenseCategory`)      | `name`                                                                      | `201`, `400`, `401`, `403`, `409`                  |
| `PATCH /api/v1/admin/expense-categories/:id` (`updateExpenseCategory`) | `name`, `isActive` (optional)                                               | `200`, `400`, `401`, `403`, `404`, `409`           |
| `GET /api/v1/admin/trip-runs/:id/expenses` (`listTripRunExpenses`)     | `categoryId`, `paymentMethod`, `from`, `to`, `page`, `pageSize`             | `200` `{ data, meta }`, `400`, `401`, `403`, `404` |
| `POST /api/v1/admin/trip-runs/:id/expenses` (`createExpense`)          | `amount`, `categoryId`, `paymentMethod`, `spentAt`, `note`, `receiptUrl`    | `201`, `400`, `401`, `403`, `404`                  |
| `GET /api/v1/admin/expenses/:id` (`getExpense`)                        | none                                                                        | `200`, `400`, `401`, `403`, `404`                  |
| `PATCH /api/v1/admin/expenses/:id` (`updateExpense`)                   | same fields as create, all optional; `note`, `receiptUrl` clear with `null` | `200`, `400`, `401`, `403`, `404`                  |
| `DELETE /api/v1/admin/expenses/:id` (`archiveExpense`)                 | none                                                                        | `204`, `400`, `401`, `403`, `404`                  |
| `POST /api/v1/admin/expenses/receipt-upload` (`presignExpenseReceipt`) | `contentType`, `sizeBytes` (as M3-07)                                       | `201` as M3-07, `400`, `401`, `403`, `503`         |

Category: `id`, `name`, `isActive`. Expense: `id`, `tripRun` (`id`, `title`), `amount`, `category` (`id`, `name`, `isActive`), `paymentMethod` (`cash` or `transaction`), `spentAt`, `note`, `receiptUrl`, `addedBy` (`id`, `name`, `image`), `editableUntil` (end of the day after the run's end date, Pakistan time; Q2), `createdAt`, `updatedAt`.

Limits: amount whole PKR 1 to 10,000,000; `spentAt` not in the future; note up to 500 characters; category name 2 to 40.

## Data and transaction behavior

- Migration `m6_02_expenses`: new enum `expense_payment_method`, new tables `expense_category` and `expense` (columns as database reference 6.5, `category_id` instead of a text category, plus timestamps and `deleted_at` on `expense`). Additive only.
- The same migration adds the ten default categories, so every database (production too) has them.
- Category names are unique in any case, enforced by the database.
- Each expense add, edit and archive runs in one transaction that also checks the run, the category and (for operations) the assignment, ownership and the edit window.
- The edit window follows the run: if its end date changes, `editableUntil` changes with it.
- Archiving a trip run leaves its expenses untouched; they are hidden with the run.

## Authorization behavior

| Role                      | Categories  | List and detail    | Add           | Edit                   | Archive |
| ------------------------- | ----------- | ------------------ | ------------- | ---------------------- | ------- |
| `super_admin`, `accounts` | read, write | all                | yes           | all                    | yes     |
| `admin`                   | read        | all                | `403`         | `403`                  | `403`   |
| `operations`              | read        | assigned runs (Q1) | assigned runs | own, until window (Q2) | `403`   |
| `sales`, `customer`       | `403`       | `403`              | `403`         | `403`                  | `403`   |
| guest                     | `401`       | `401`              | `401`         | `401`                  | `401`   |

Follows section 7. Without `expenses:read:all` (operations) only assigned runs; without `expenses:update:all` only own rows in the window. Receipt upload: as Add.

## Error behavior

| Case                                         | Status | Message                                                                   |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------- |
| Bad body, query or `id`; future `spentAt`    | `400`  | the standard validation message                                           |
| Category missing or inactive                 | `400`  | `Choose an active expense category` (on `categoryId`)                     |
| Receipt address not from our storage         | `400`  | `Upload the receipt photo first` (on `receiptUrl`)                        |
| Run, expense or category missing or archived | `404`  | `Trip run not found` / `Expense not found` / `Expense category not found` |
| Operations not assigned to the run           | `403`  | `You are not assigned to this trip run`                                   |
| Operations edits someone else's expense      | `403`  | `You can edit only the expenses you added`                                |
| Operations edits after the window            | `403`  | `Expenses can be edited until 24 hours after the trip ends`               |
| Category name taken                          | `409`  | `An expense category with this name already exists`                       |

## Observability behavior

Add, edit and archive log the expense id, run id, actor id and changed field names at `log` level; category changes log the category id and actor id. Never the note or receipt address.

## Decisions (owner, December 5th, 2026)

- Q1: operations sees and adds expenses only on runs they are assigned to, and edits only their own (AC-6). Until M6-01b, a run's only assigned person is its creator.
- Q2: operations edits until 24 hours after the trip ends (AC-7).
- Q3 A: any run status takes expenses (AC-10). Q4 A: receipt photos are in this slice (AC-9).

## Implementation notes

- Migration `20261205180000_m6_02_expenses`: SQL from the schema difference, plus by hand an amount check (above 0), a unique index on `lower(name)` and the ten default categories.
- Permissions follow the leads pattern: `expenses:read` and `:update` let operations in; `expenses:read:all` (every run) and `expenses:update:all` (any row, any time) are what accounts, admin and `super_admin` add. The `:own` keys are gone.
- Receipt photos have their own route (`POST /admin/expenses/receipt-upload`, `expenses:create`) so accounts can upload without the content permission; the M3-07 photo route is unchanged.
- `spentAt` allows 5 minutes of phone clock drift before it counts as "in the future".

## Test evidence

Red (tests before the code): unit 3 files failed (`expenses.logic.js` missing, `isUploadedFileUrl` missing, 13 permission cells); HTTP 3 files failed (migration missing, `expense` table missing, 9 routes missing from the audit).

Green (after the code): full local run, unit 67 files, 963 tests; HTTP 57 files, 563 of 563. Lint, format check and typecheck clean; `openapi:export` adds 5 paths and 10 schemas, nothing existing changed.

| AC    | Level | File                                        | Test name                                   |
| ----- | ----- | ------------------------------------------- | ------------------------------------------- |
| AC-1  | e2e   | `test/admin-expense-categories.e2e-spec.ts` | `lists the ten default categories`          |
| AC-2  | e2e   | `test/admin-expense-categories.e2e-spec.ts` | `adds, renames, deactivates; duplicate 409` |
| AC-3  | e2e   | `test/admin-expenses.e2e-spec.ts`           | `adds an expense; spentAt defaults to now`  |
| AC-4  | e2e   | `test/admin-expenses.e2e-spec.ts`           | `inactive category refused, old rows kept`  |
| AC-5  | e2e   | `test/admin-expenses.e2e-spec.ts`           | `category, method and date filters`         |
| AC-6  | e2e   | `test/admin-expenses.e2e-spec.ts`           | `only assigned operations; edits own`       |
| AC-7  | unit  | `src/expenses/expenses.logic.spec.ts`       | `edit window from the run end date`         |
| AC-7  | e2e   | `test/admin-expenses.e2e-spec.ts`           | `edit after the window 403 for operations`  |
| AC-8  | e2e   | `test/admin-expenses.e2e-spec.ts`           | `archive hides the expense`                 |
| AC-9  | e2e   | `test/admin-expenses.e2e-spec.ts`           | `receipt from our storage only`             |
| AC-9  | unit  | `src/uploads/uploads.logic.spec.ts`         | `expense receipt address check`             |
| AC-10 | e2e   | `test/admin-expenses.e2e-spec.ts`           | `archived run 404, any status allowed`      |
| roles | e2e   | both files                                  | `each role allowed or forbidden`            |
