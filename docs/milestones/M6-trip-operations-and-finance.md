# M6 - Trip operations and finance

| Field              | Value                                                                                                          |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| Repo               | `turaco-api`                                                                                                   |
| Previous milestone | M5                                                                                                             |
| Counterpart        | `turaco-web` milestone M6 (this repo goes first: build the endpoint and export `openapi.json`)                 |
| Standards          | `docs/STANDARDS.md`                                                                                            |
| Also read          | `docs/reference/database.md`, `docs/reference/roles-and-permissions.md`, `docs/reference/quotation-pricing.md` |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M6-01-trip-runs`
- `M6-01b-trip-run-staff` (owner, December 5th, 2026, M6-02 Q1; built December 12th, 2026): assign staff to a trip run; operations then see and add expenses (M6-02) and see the trip summary (M6-05) only on runs they are assigned to, instead of runs they created. Web counterpart: web `M6-09-trip-run-staff` (the staff picker on the run page and the runs list's Staff filter)
- `M6-01c-staff-options-for-every-staff-role` (owner, December 12th, 2026; web M6-09 Q2 B): `GET /admin/trip-runs/staff-options` opens to every staff role (`trip-runs:read` instead of `trip-runs:update`; names and pictures only), so admin, sales and accounts can filter the runs list by staff. Who can change a run's staff is unchanged. M6-01b merged without it (pull request #90). Needs its own spec (or a Prompt C on M6-01b)
- `M6-02-expenses-and-categories`: edit window rule, category endpoints
- `M6-02b-expense-day-totals` (owner, December 11th, 2026; web M6-04 Q1 A): the expenses list also returns `days` (Pakistan day, count, amount) over every row the filters match, for the web's daily subtotals. Spec drafted and approved December 11th, 2026
- `M6-03-payments-and-receipt-numbers`: RC numbers in a transaction, concurrency test
- `M6-04-receipt-pdf-and-whatsapp-text`
- `M6-05-trip-summary`
- `M6-06-reports-and-csv`

---

**Goal:** Know what each trip costs, what was received and what was earned.

**Features covered**

- Trip runs (create from scratch, a quotation or a departure)
- Expense entry with optional receipt photo
- Customer payments ledger with PDF receipts
- Per-trip summary and date-range reports; CSV export

**Endpoints**

| Method    | Path                                     | Who                                                           | Purpose                                          |
| --------- | ---------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------ |
| GET/POST  | `/admin/trip-runs`                       | operations, accounts, super_admin (admin: GET only)           | List / create                                    |
| GET/PATCH | `/admin/trip-runs/:id`                   | same                                                          | Read / update (status, dates)                    |
| PUT       | `/admin/trip-runs/:id/staff`             | operations (runs they are on), super_admin                    | Set the operations staff on a run (M6-01b)       |
| GET       | `/admin/trip-runs/staff-options`         | all staff (M6-01c)                                            | Operations people who can be put on a run        |
| GET       | `/admin/trip-runs/:id/expenses`          | operations (assigned runs), accounts, super_admin, admin      | List expenses (filters)                          |
| POST      | `/admin/trip-runs/:id/expenses`          | operations (assigned runs), accounts, super_admin             | Add expense                                      |
| PATCH     | `/admin/expenses/:id`                    | author (operations) within edit window, accounts, super_admin | Edit                                             |
| DELETE    | `/admin/expenses/:id`                    | accounts, super_admin                                         | Archive                                          |
| GET       | `/admin/trip-runs/:id/payments`          | accounts, super_admin, admin; sales (runs from their leads)   | List payments                                    |
| POST      | `/admin/trip-runs/:id/payments`          | accounts, super_admin                                         | Record a payment                                 |
| GET       | `/admin/payments/:id/receipt`            | accounts, super_admin                                         | Receipt PDF                                      |
| GET       | `/admin/receipt-stamp`                   | admin, super_admin                                            | 5-minute link to the signed stamp (M9-11)        |
| GET       | `/admin/trip-runs/:id/summary`           | operations (assigned runs), accounts, super_admin, admin      | Totals: received, spent by category, profit/loss |
| GET       | `/admin/reports/trip-runs?from=&to=`     | accounts, super_admin, admin                                  | Range report                                     |
| GET       | `/admin/reports/trip-runs.csv?from=&to=` | accounts, super_admin, admin                                  | CSV export                                       |
| GET/POST  | `/admin/expense-categories`              | accounts, super_admin (operations and admin read)             | List and add expense categories                  |
| PATCH     | `/admin/expense-categories/:id`          | accounts, super_admin                                         | Rename or deactivate a category                  |
| GET       | `/admin/payments/:id/whatsapp-text`      | accounts, super_admin                                         | Receipt summary as copyable WhatsApp text        |

**Business rules**

- Expense: amount greater than 0; category must be active; `spent_at` defaults to now; payment method is `cash` or `transaction`.
- Payment: amount greater than 0; each gets a sequential receipt number (`RC-2026-0001`); the receipt PDF is generated from the saved record.
- Payments and expenses are never hard deleted. Corrections are edits with an audit entry, or a reversing entry.
- Profit/loss = total payments received minus total expenses. Also show the **expected** amount (quotation total) and the **balance due**.
- Operations staff can edit only their own entries and only until 24 hours after the run ends (M6-02 Q2).
- Operations see and add expenses, and read the trip summary, only on runs they are assigned to (M6-02 Q1; the staff list comes in M6-01b, until then the run's creator).
- Receipt photos are uploaded straight to storage; the API stores only the URL.
- Operations has no access to payments (owner, November 9th, 2026; decision 29).
- The website's payment schedule is the list of payments with a running balance against the expected amount; there are no planned due dates.

**Acceptance criteria**

- Summary numbers equal the sums of the underlying rows (add a test)
- Recording a payment returns a valid receipt number and PDF
- An operations user cannot read or change payments
