# M4-08 Dashboard insights: notes

Drafted December 3rd, 2026; owner answers the same day.

## Findings while drafting

- The `lead` table has no `confirmedAt` column; status changes are only kept as text in `history` lead notes. Counting by confirmed date would need a migration and could not fill old leads reliably.
- The leads list already filters by received date on Pakistan days (`createdFrom`, `createdTo`), by assignee, source and city, but not by trip.
- `operations` and `accounts` have no `leads:read`, so they get `403` here (web milestone M4: "operations and accounts see none of the lead insights").

## Owner answers (December 3rd, 2026)

Owner: "keep suggestions - approved if no more questions".

- Q1 Success rate. Example: Ayesha has 20 leads this month, 4 confirmed, 6 lost, 10 still open. Options: A confirmed out of all handled (20%); B out of finished leads only (40%); C both. Chosen: A, one plain number that matches "customers dealt with".
- Q2 Which date puts a lead in a month. Example: received November 28th, confirmed December 4th. Options: A received date; B confirmed date (new `confirmedAt` column, migration, old leads empty). Chosen: A, no migration and the leads list totals match the dashboard numbers.
- Q3 Default period with no dates. Options: A current month; B last 3 months. Chosen: A.
- The assumptions in the spec stay as drafted (invalid leads left out, current assignee gets the credit, top 10 plus "other", at most 24 months, no trip filter in the leads list yet).
