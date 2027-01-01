# M2-15 Staff search by phone: notes

## Checked on December 1st, 2026

- `GET /admin/staff` builds its search in `StaffService.buildWhere`: `q` matches only `name` and `email` (case-insensitive contains).
- `user.phone` is written only through `PATCH /me`, which uses `normalizePhone`, so it is always E.164 (`+923001112233`) or `null`. The seed uses the same form.
- `phoneSearchDigits` in `src/common/phone/phone.logic.ts` already turns typed text into digits without the leading zero, and returns `null` for fewer than 4 digits. Leads (`lead-filters.ts`) and vendors (`vendor-filters.ts`) use it with a `contains` match. `0300 1112233` gives `3001112233`; `+92 300 1112233` gives `923001112233`; both are inside `+923001112233`.
- The web spec `M2-15-staff-search-by-phone` (approved November 30th, 2026) sends `q` as typed and waits for this slice. Its Q1 A: only the main phone matches.
- The existing staff search test is `AC-6 lists staff only, paginated, filtered and searched` in `test/staff-admin.e2e-spec.ts`.

## Questions and owner answers (December 1st, 2026)

### Q1 Mixed text

If Ayesha types `ali1234`, should `1234` also be tried as a phone?

- A: yes, any text with 4 or more digits also searches the phone, like the leads and vendor searches.
- B: only when the text looks like a phone (digits, spaces, `+`, `-` and brackets only).
- Recommended: A (same rule everywhere; the matching phone is visible on the row).

Owner: "1 a, approved"

Result: A. Recorded in the spec's Decisions.

## Approval

Owner: "1 a, approved". The spec is approved on December 1st, 2026.
