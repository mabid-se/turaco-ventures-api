# M2-15 Staff search by phone

Status: implemented
Repo: api
Related spec: API `M2-14-profile-fields-and-avatars` (the staff list this extends); web `M2-15-staff-search-by-phone` (waits for this slice)
Drafted: December 1st, 2026
Approved: December 1st, 2026 (owner)
Implemented: December 1st, 2026
Notes: `docs/specs/M2/m2-15-staff-search-by-phone.notes.md`
Tests: first (HTTP e2e), see Test evidence

## Goal

The super admin finds a staff member on `GET /admin/staff` by their phone number, however it is typed, as well as by name or email.

## Non-goals

- The second phone and the emergency contact phone never match (web M2-15 Q1 A: only the phone the list shows).
- No phone search on invites (an invite has no phone) or on `GET /admin/staff/options`.
- No change to the other staff filters, sorting, pages or the response shape.
- No migration: phones are already stored in one form (`+923001112233`, M2-05).

## Acceptance criteria

AC-1 Local form
Given staff member Bilal with phone `+923001112233`
When the super admin calls `GET /admin/staff?q=0300 1112233`
Then Bilal is in the list.

AC-2 International and bare forms
Given Bilal as in AC-1
When `q` is `+92 300 1112233`, `923001112233`, `3001112233` or `0300-1112233`
Then Bilal is in the list each time.

AC-3 Part of a number
Given Bilal as in AC-1
When `q` is `1112233` (the last digits only)
Then Bilal is in the list.

AC-4 No false matches
Given Bilal as in AC-1 and Ayesha with phone `+923214445566`
When `q` is `0300 1112233`
Then Ayesha is not in the list, and a number nobody has returns an empty list with `total: 0`.

AC-5 Short digit runs are not a phone search
Given Bilal as in AC-1
When `q` has fewer than 4 digits (for example `300`)
Then only name and email are matched, so Bilal is not returned for `300`.

AC-6 Main phone only
Given Bilal with second phone `+923339998877`
When `q` is `0333 9998877`
Then Bilal is not in the list.

AC-7 Name and email still match
Given the existing staff search
When `q` is part of a name or an email
Then it matches as before (unchanged).

AC-8 Works with the other filters
Given Bilal (`sales`, active) and the filters `role=operations`
When `q` is `0300 1112233`
Then Bilal is not in the list; the filters and `q` all apply together.

## Affected modules

- `staff` module: the staff list search (`GET /admin/staff`) and the `q` description in its query DTO.
- `openapi.json`: only the `q` description changes.
- Reuses the shared phone search rule from `src/common/phone` (the one the leads and vendor searches use).

## API contract

| Method and path                         | Request                                                               | Responses                                                     |
| --------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------- |
| `GET /api/v1/admin/staff` (`listStaff`) | `q` now matches the name, email or main phone; other params unchanged | 200 `StaffListResponseDto` unchanged; 400, 401, 403 as before |

New `q` description: "Matches the name or the email (case-insensitive), or the main phone however it is typed (`0300 1112233`, `+92 300 1112233`)".

## Data and transaction behavior

Read only. The typed text is reduced to its digits, without a leading `0` (AC-1, AC-2), and the stored phone must contain them. No transaction, no migration.

## Authorization behavior

No change: `super_admin` only. `admin`, `sales`, `operations`, `accounts` and `customer` get `403`; signed out gets `401`.

## Error behavior

No change: `q` longer than 100 characters is `400` in the standard error shape. A `q` that matches nobody is `200` with an empty list, never an error.

## Observability behavior

No new logs. The search text (which may be a phone) is never logged.

## Decisions (owner, December 1st, 2026)

- Q1 A: any `q` with 4 or more digits also searches the phone, even mixed with letters (`ali1234`), like leads and vendors.

## Assumptions

- The 4-digit minimum and digit cleaning are the existing shared rule (leads M2-13, vendors M3-01); this slice does not change it.

## Test evidence

Red (tests before the code): `npm run test:e2e -- test/staff-admin.e2e-spec.ts`: `Tests 6 failed | 12 passed (18)`. AC-1 to AC-5 and AC-8 failed with `expected [] to include <id>` (no phone match yet). AC-6 passed, as it should before and after the change.

Green (after the code): same file `Tests 18 passed (18)`. `npm run lint`, `format:check` and `typecheck` clean. `openapi:export` changes only the `q` description.

Full `npm test`: unit 51 files, 814 tests passing; e2e 37 files, 403 tests passing.

Plan:

| AC   | Level | File                           | Test                                                     |
| ---- | ----- | ------------------------------ | -------------------------------------------------------- |
| AC-1 | HTTP  | `test/staff-admin.e2e-spec.ts` | M2-15 AC-1 local form finds the staff member             |
| AC-2 | HTTP  | `test/staff-admin.e2e-spec.ts` | M2-15 AC-2 international, bare and dashed forms match    |
| AC-3 | HTTP  | `test/staff-admin.e2e-spec.ts` | M2-15 AC-3 last digits match                             |
| AC-4 | HTTP  | `test/staff-admin.e2e-spec.ts` | M2-15 AC-4 other phones and unknown numbers do not match |
| AC-5 | HTTP  | `test/staff-admin.e2e-spec.ts` | M2-15 AC-5 fewer than 4 digits is not a phone search     |
| AC-6 | HTTP  | `test/staff-admin.e2e-spec.ts` | M2-15 AC-6 second phone does not match                   |
| AC-7 | HTTP  | `test/staff-admin.e2e-spec.ts` | existing AC-6 search test still passes                   |
| AC-8 | HTTP  | `test/staff-admin.e2e-spec.ts` | M2-15 AC-8 phone search combines with the role filter    |
