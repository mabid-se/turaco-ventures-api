# M6-01 Trip runs: notes

Owner answers, December 5th, 2026. Spec `docs/specs/M6/M6-01-trip-runs.spec.md`, drafted and approved the same day.

## Q1 Who writes trip runs

The M6 milestone table lets `accounts` create and edit trip runs ("operations, accounts, super_admin (admin: GET only)"). Section 7 and `src/auth/permissions.ts` (`trip-runs:create`, `:update`, `:delete`) allow only `operations` and `super_admin`; `admin`, `sales` and `accounts` read.
Options: A keep section 7; B add `accounts` as a writer.
Owner: "keep suggestions" (A). Section 7 and the code already agree; accounts works on payments and expenses, not on the run itself. The milestone table is the one out of step.

## Q2 Which quotations start a run

Options: A only accepted quotations, one active run each; B sent or accepted, several runs per quotation.
Owner: "keep suggestions" (A). An accepted quotation is the booking; one run per quotation keeps the later expected amount and balance due (quotation total, M6-05) counted once.

## Q3 A group departure

Example: the Naran bus with 3 families on one departure.
Options: A one run per departure, staff type a group name as `customerName`; B one run per family, several per departure.
Owner: "keep suggestions" (A). One run holds the shared bus and hotel costs, so the profit of the departure is in one place.
Effect on the spec: a departure that already has an active run answers `409` `This departure already has a trip run` (AC-5, Data, Error behavior).

## Q4 Can a finished run be reopened

Options: A completed and cancelled are final; B `super_admin` may move a run back to ongoing.
Owner: "keep suggestions" (A). Allowed changes: planned to ongoing or cancelled, ongoing to completed or cancelled (AC-7). A run closed by mistake is fixed by creating a new one.

## Approval

The owner replied "keep suggestions - approved", which approved the spec with all recommended answers on December 5th, 2026.

## Other notes

- Found while drafting: the end date filled from a trip follows the M3-10 AC-8 rule (Day 0 adds one night before), the same as `/me/itineraries`.
- The milestone endpoint list has no `DELETE /admin/trip-runs/:id`; the spec adds it as an archive because section 7 gives operations and `super_admin` D on trip runs and decision 38 says deleting means archiving.
- The web milestone lists "destination(s)" as a trip run field; the database reference has none. The spec leaves it out: a run linked to a trip shows the trip's destinations.
