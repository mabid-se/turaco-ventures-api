# M6-01b Trip run staff: notes

Drafted December 12th, 2026. Spec `docs/specs/M6/M6-01b-trip-run-staff.spec.md`.

## Where this comes from

- M6-02 Q1 (owner, December 5th, 2026): "expense to a particular trip can be seen by the staff assigned to it. not every operation staff member." Trip runs had no staff list, so M6-02 and M6-05 treat a run's creator as its only assigned person "until M6-01b".
- The milestone line was added to `docs/milestones/M6-trip-operations-and-finance.md` on December 12th, 2026; the open task was already in `docs/PROGRESS.md`.

## Found while drafting

- The rule "assigned = created the run" lives in one pure function, `isAssignedToRun` in `src/expenses/expenses.logic.ts`, used by the expenses service and the trip summary in `src/reports/reports.service.ts`. Both change to read the staff list.
- `GET /admin/staff/options` (M2-13) lists sales, admin and `super_admin` for lead assignment and needs `leads:assign`, which operations does not have. So the spec adds a small options route under trip runs instead of changing the staff module.
- The `staff` filter copies the leads `assignee` filter (`me`, `none`, user ids, up to 20, include or exclude), following the owner's list filter rule of November 26th, 2026.
- Removed people are soft deleted (`deleted_at`), as M3-01b does for vendor bank accounts, following the owner's "never delete data" rule (December 7th, 2026).
- The M7-01 audit log covers only users, payments, expenses and quotations, so staff changes are log lines; a later slice can add a `trip_run` entity if the owner wants it.
- Build: declare `GET staff-options` before `GET :id` in the trip runs controller, or "staff-options" is read as a run id (`400`).
- AC-6 (the backfill) runs once inside the migration. The HTTP tests start from an empty database, so it is checked by hand on the development database: count live runs with an operations creator before migrating, and live staff rows after.

## Checked against the web docs (December 12th, 2026)

- Agrees: web M6-01 shows every run to all staff (Q4 A); web M6-02 keeps the header and Details when the Overview answers `403`; web M6-03 shows the same `403` message; web `PROGRESS.md` lists API M6-01b as open.
- Gap (fixed December 12th, 2026): the web had no slice for picking staff on a run (web M6-08 lists it as a non-goal). Web `M6-09-trip-run-staff` is now recorded in the web M6 milestone and `PROGRESS.md`.
- Not yet committed in the web repo (December 12th, 2026): the web `PROGRESS.md`, M6 milestone and `requirements-full.md` changes.
- Naming: web M6-01 notes Q4 option B named a possible dashboard slice "M6-09"; it was not chosen (A), so web `M6-09` is the staff picker.
- Stale after the build: web M6-02, M6-03 and M6-08 notes say operations' runs are "the runs it created, until API M6-01b".
- Fixed December 12th, 2026: API section 7 and `roles-and-permissions.md` now say operations works on expenses and reads the trip summary only on runs assigned to them; the API M6 endpoint tables and business rules say the same, with the two new routes; so does the web roles table. The web M2-09 spec keeps its old table, as an implemented spec.
- Fixed December 12th, 2026 (not part of this slice): API section 7 gave sales "R" on every payment; it now says runs from their own leads' quotations, as API M6-03 Q2 B and the web roles table.

## Owner answers (December 12th, 2026)

- The owner asked for the questions in plain words, then answered "1 a, 2 a, 3 a, 4 a": all four recommendations.
- A second gap check (same day) raised three more; the owner answered "keep suggestions":
  - Q5 A: the web picker sends the whole list, so checking everyone would block every save once one person is deactivated. Only people being added are checked; others stay with `active: false`.
  - Q6 A: without it, any operations user could add themselves to a run and see its expenses. `super_admin` changes any run; operations only runs it is on. A run created by `super_admin` has nobody on it, so `super_admin` puts the first person on.
  - Q7 A (no recommendation was given; the default is the current code): opening, editing and archiving one expense use the same "assigned" check as the list, so a removed person loses their own expenses too.
- Kept as is: the web dashboard "Upcoming trip runs" card shows operations every run (Q4 A); a "my runs" card would need an API dashboard change.

## After the build

- Done December 12th, 2026: the "until M6-01b" comment is gone from `expenses.logic.ts`; the M6-02 and M6-05 notes say they are superseded on that point.
- Built: migration `20261212120000_m6_01b_trip_run_staff`, applied to the local test database only. The development and production databases get it from `prisma migrate deploy`.
- Changed December 12th, 2026 (Prompt C): two replaces of the same run at the same instant could both add one person, and the partial unique index made the second answer `500`. The replace now locks the run's row first (`FOR UPDATE`, as `src/trips/trip-lock.ts` does for trips), so the saves run one after the other and none fails. A `409` was the other option; it would make the web retry for no gain, since a replace is meant to win.
- "Sees every run" (`expenses:read:all`) decides who changes any run's list and who is not added at create, so no new permission key is needed: of the roles that write trip runs, only `super_admin` has it.
