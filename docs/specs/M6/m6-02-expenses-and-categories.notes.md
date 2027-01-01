# M6-02 Expenses and categories: notes

Drafted December 5th, 2026. Spec `docs/specs/M6/M6-02-expenses-and-categories.spec.md`.

## Found while drafting

- The M6 milestone lets operations list every expense on a run; section 7 and `src/auth/permissions.ts` give operations only `expenses:read:own` and `expenses:update:own` ("CRU, own entries; no delete"). Q1 asks which one wins; the spec drafts the section 7 rule.
- The milestone's edit window says "for example 24 hours". Q2 asks to confirm it and what it counts from.
- `permissions.ts` has no expense category keys. The milestone table gives categories read to operations and admin, write to accounts and `super_admin`; the spec adds three keys with those roles.
- The database reference lists `category` as a text column next to an `expense_category` table. The spec links the expense to the table (`category_id`) so a rename shows everywhere and an inactive category can be checked.
- The ten default categories are added by the migration, not the seed, because seeding is manual and production would otherwise start with an empty list.
- The audit log (who changed what, with before and after) is `M7-01-audit-log`. Until then expense edits and archives are log lines with changed field names only.
- Upload links today accept only `destination`, `trip`, `hotel` and `vehicle`, and need `content:update` (operations and `super_admin`), so accounts cannot upload. Q4 adds an `expense` purpose with its own permission check. Receipt files use the same unguessable key rule as photos (`expense/<year>/<uuid>.<ext>`); a later slice can move them to a private bucket if needed.
- `GET /admin/expenses/:id` is not in the milestone table; the spec adds it so the web edit form can load one expense.

## Owner answers (December 5th, 2026)

- Q1 (what operations sees): owner: "if two persons from operations staff are assigned to one trip then shouldn't both see these. the permissions should be modified user base or trip base." Trip runs have no assigned staff today, so the spec takes the trip-based route: every operations user reads every expense on any run; editing stays limited to the expenses they added. `operations` moves from `expenses:read:own` to `expenses:read`. If only assigned staff should see a run, that needs a "staff on a run" list on trip runs: a separate slice.
- Q2 (edit window): owner: "24 hours after the trip ended". The trip ends at the end of the run's end date (Pakistan time), so operations can edit until the end of the next day. The window follows the run's current end date.
- Q3: A (any status; archived runs refused). Q4: A (receipt photos in this slice).
- Superseded on "assigned" by M6-01b (December 12th, 2026): assigned now means on the run's staff list, not its creator.
- Q1 changed (same day): owner: "expense to a particular trip can be seen by the staff assigned to it. not every operation staff member." So operations sees, adds and edits (own, within the window) expenses only on runs they are assigned to; others get `403`. Trip runs have no assigned staff yet, so a small slice `M6-01b-trip-run-staff` must add that list first. The permission keys stay as they are: `expenses:*:own` for operations means "runs assigned to me", checked by the service.
