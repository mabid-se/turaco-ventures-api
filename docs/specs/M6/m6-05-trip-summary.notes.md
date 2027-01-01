# M6-05 Trip summary: notes

Drafted December 6th, 2026. Spec `docs/specs/M6/M6-05-trip-summary.spec.md`.

## Found while drafting

- `permissions.ts` already has `reports:read:trip` (`super_admin`, `admin`, `operations`, `accounts`), matching section 7 ("Reports: operations R, trip level"). Sales has `payments:read` but no reports key, so sales gets `403` on the summary.
- Decision 29 (operations has no access to payments) and section 7 (operations reads trip-level reports) pull in different directions; Q1 settles it.
- `expected` and `balanceDue` use the same rule as the M6-03 payments list `totals`, so the two screens never disagree.
- Operations' "assigned runs" are the runs it created until M6-01b, as in M6-02. Superseded by M6-01b (December 12th, 2026): the run's staff list decides.
- No migration: the summary only adds up `payment` and `expense` rows.

## Owner answers (December 6th, 2026)

Owner: "1 a, 2 b, 3 a", then approved the spec the same day.

- Q1 A: operations sees spending only (`spent`, `expenseCount`, `spentByCategory`); `expected`, `received`, `balanceDue`, `paymentCount`, `profit` and `expectedProfit` are `null` for them. Rejected: B (`403` on the summary) and C (show everything, which would change decision 29).
- Q2 B: the summary also returns `expectedProfit` = `expected` minus `spent` (`null` without a quotation), so the owner sees what a run will earn once fully paid. Rejected: A (only `profit` = received minus spent).
- Q3 A: spending is split by category only. Rejected for now: B (`spentByMethod`, cash or transaction totals); M6-06 reports can add it.
