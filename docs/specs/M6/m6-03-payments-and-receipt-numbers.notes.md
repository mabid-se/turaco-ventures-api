# M6-03 Payments and receipt numbers: notes

Drafted December 5th, 2026. Spec `docs/specs/M6/M6-03-payments-and-receipt-numbers.spec.md`.

## Found while drafting

- The database reference says a payment links to `trip_run_id (or quotation_id)`. The milestone's routes are all under `/admin/trip-runs/:id/payments`, and M6-01 lets staff create a run from an accepted quotation, so the draft makes `trip_run_id` required (Q4).
- `permissions.ts` already has `payments:read` (`super_admin`, `admin`, `sales`, `accounts`) and `payments:create/update/delete` (`super_admin`, `accounts`). Sales reads only their own leads' quotations (decision 32), so Q2 suggests the same scope for payments through a new `payments:read:all` key, the pattern leads and expenses already use.
- The receipt PDF (`GET /admin/payments/:id/receipt`) and WhatsApp text are left to M6-04 so this slice stays at about ten criteria. M5-03 (`/me/payments`) waits for both.
- `GET /admin/payments/:id`, `PATCH` and `DELETE` are not in the milestone table; the spec adds them so accounts can open, correct and archive a payment (the `payments:update` and `:delete` keys already exist).
- Receipt numbers reuse the quotation number pattern from M4-03: a per-year counter row raised in the same transaction as the insert. A failed save rolls the counter back, so no number is lost; an archived payment keeps its number, so receipts already given out stay unique.
- The year comes from the day the payment is recorded (Pakistan time), as `QT-` numbers do. A payment dated December 31st but recorded on January 2nd gets the new year's number.
- Amount limit 1 to 10,000,000 PKR copies expenses; overpayment is allowed and shows as a negative `balanceDue`.
- `receivedBy` is the staff member who records the payment. Recording money collected by someone else (for example a guide) is not covered.
- "Corrections are edits with an audit entry, or a reversing entry" (milestone): until M7-01 the audit entry is a log line with changed field names.

## Owner answers (December 5th, 2026)

Owner: "keep suggestions - approved". This took every recommended answer and approved the spec the same day.

- Q1 A: accounts fix a mistake by editing the payment (amount, method, date, reference, note); the receipt number and run never change. Rejected: B (archive and record again with a new number).
- Q2 B: sales sees payments only on runs made from quotations of leads assigned to them; other runs answer `404`, like their other quotations. Rejected: A (every run).
- Q3 A: the payments list carries `expected`, `received` and `balanceDue` now. M6-05 adds expenses and profit. Rejected: B (all totals in M6-05).
- Q4 A: payments go only on trip runs; for an advance, staff first create the run from the accepted quotation (M6-01). Rejected: B (payments on quotations too).
- The smaller defaults stand: amount 1 to 10,000,000 PKR, and the receipt year is the Pakistan year the payment is recorded.
