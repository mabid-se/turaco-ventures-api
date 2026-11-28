# M2-14 notes: owner Q&A

Answered by the owner on November 28th, 2026 ("1 b, 2 a, 3 only the person plus admins").

## Q1 Active filter on the staff list

- Asked: keep `isActive=true|false` (A), or repeated `status=active&status=deactivated` with `statusMode`, like every other filter (B). Recommended B.
- Answer: B. The web builds every filter chip the same way. `isActive` is removed from `GET /admin/staff`; the web's staff page (web M2-06) is not built yet, so nothing breaks.

## Q2 Last sign-in

- Asked: show the newest sign-in, usually the current one (A), or the one before it (B). Recommended A.
- Answer: A.
- Why a column: Better Auth deletes the session row on sign-out, so sessions cannot answer "when did this person last sign in". `user.last_sign_in_at` is set whenever a session is created.

## Q3 Who sees the personal fields

- Asked: only the person for now (A), or staff now (B). Recommended A.
- Answer: "only the person plus admins". Read as `super_admin` and `admin`. No staff route returns these fields in M2-14 (there is no staff or customer detail route yet); the first route that does follows this rule and adds its permission key in `src/auth/permissions.ts`.
- Follow-up (owner, November 28th, 2026): "we can show it in the user's list table if needed but not now". No staff route in M2-14; if the owner later needs the fields, they are added as columns of the user (staff) list table, for `super_admin` and `admin` only, in their own spec.
