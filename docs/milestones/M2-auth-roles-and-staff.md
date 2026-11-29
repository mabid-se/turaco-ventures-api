# M2 - Authentication, roles and staff

| Field              | Value                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| Repo               | `turaco-api`                                                                                                 |
| Previous milestone | M1                                                                                                           |
| Counterpart        | `turaco-web` milestone M2 (this repo goes first: build the endpoint and export `openapi.json`)               |
| Standards          | `docs/STANDARDS.md`                                                                                          |
| Also read          | `docs/reference/roles-and-permissions.md`, `docs/reference/api-conventions.md`, `docs/reference/database.md` |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M2-01-better-auth-setup`: email, Google, Facebook, verification, reset
- `M2-02-roles-guard-and-permissions`: @Roles, permissions.ts, test helper per role
- `M2-03-staff-invites-and-deactivation`: invite, accept (the invited person sets a password), deactivate
- `M2-04-leads-inbox-endpoints`
- `M2-05-profile-endpoints`
- `M2-06-first-super-admin-seed`
- `M2-07-admin-dashboard-counts`: new leads, open quotations, upcoming trip runs
- `M2-08-lead-assignee-required`: a lead past `new` must have an assignee (owner, November 14th, 2026)
- `M2-09-admin-role-requirements-alignment`: decision 32 written into the requirements (documentation only)
- `M2-10-admin-role-and-lead-visibility`: `admin` in the `UserRole` enum (one migration) and in `ROLES`/`STAFF_ROLES`; the matrix row in `permissions.ts`; the staff invite and role-change role lists (only `super_admin` invites or promotes an `admin`); assignees `sales`, `admin` and `super_admin` (the M2-08 rule stays); `GET /admin/leads` and `GET /admin/leads/:id` scoped to the assignee for `sales` (`404` for someone else's lead); `PATCH /admin/leads/:id` refusing an assignee change from `sales` (`403`); `403` on lead routes for `operations` and `accounts`; `GET /admin/dashboard` counting only the caller's leads for `sales`; export `openapi.json`
- `M2-11-gmail-api-auth-email`: verification, reset and staff-invite emails sent from one Gmail account through the Gmail API instead of Resend, so they reach any address without a domain (owner, November 19th, 2026); every failed send is logged with a reason; `resend` removed; setup in `docs/reference/gmail-api-email-setup.md`
- `M2-12-client-ip-behind-proxies`: read the visitor's real IP behind the Vercel rewrite and Render's proxy, so sessions record it and Better Auth's rate limits count per visitor; a forged header sent straight to Render is not trusted (owner, November 21st, 2026; found by the web's M2-01 live check)
- `M2-13-leads-inbox-support`: lead number, sorting, multi-value include and exclude filters, search by lead number, `travelEndDate` on list rows, `GET /admin/staff/options` (owner, November 26th, 2026; from the web's M2-08 round 3 review; after `M3-05`)
- `M2-14-profile-fields-and-avatars`: profile fields (second phone, city, preferred contact, emergency contact, date of birth), last sign-in and sign-in methods on `GET /me`, `image` on person references (owner, November 26th, 2026; before web M2-07)
- `M2-15-staff-search-by-phone`: `q` on `GET /admin/staff` also matches the phone, however it is typed (`0300 1112233`, `+92 300 1112233`, `3001112233`) (owner, November 29th, 2026, web M2-06 Q1: phone search is a must; before web `M2-15-staff-search-by-phone`)

---

**Goal:** Secure login, role checks, staff management and a leads inbox for staff.

**Features covered**

- Better Auth: email + password, Google, Facebook; email verification and password reset
- Auth emails (verification, reset, staff invite) are sent through the Gmail API from one Gmail account until the business has a domain (decision 34, M2-11)
- Auth lives in this API (owner, November 9th, 2026; decision 26): Better Auth, mounted at `/api/auth/*` as Express middleware (built in M2-01), owns `user`, `session`, `account` and `verification`; `staff_invite` is added in M2-03. The web is a Better Auth client; it reaches `/api/auth/*` and logged-in `/api/v1/*` through Next.js rewrites, so the session cookie is first-party on the web's domain (Vercel and Render are different sites). Better Auth's trusted origins and `CORS_ORIGINS` list the web origins, and `GET /me` is the web's session source (user, role, active)
- `role` on users; `RolesGuard` and `@Roles()` decorator; permissions file (section 7)
- Staff invitations: super admin invites by email with a role; invite expires
- Deactivate a staff user (cannot log in)
- Leads inbox endpoints (read, status change, notes). Added by `M2-13-leads-inbox-support` (owner, November 26th, 2026): a lead number `TV YYMM.serial` on every lead, sorting (received on, name, expected dates), several values and an exclude form for every filter, search by lead number, `travelEndDate` on the list rows, and `GET /admin/staff/options` for the super admin and admins
- User profile endpoints. Added by `M2-14-profile-fields-and-avatars` (owner, November 26th, 2026; decision 37): `PATCH /me` also takes an optional second phone, city, preferred contact (`whatsapp` or `call`), an emergency contact (name and phone) and date of birth (a calendar day); `GET /me` also returns them, the last sign-in time and the sign-in methods (email and password, Google, Facebook); person references in lists (staff, lead assignees, note authors) carry the photo (`image`) so the web can show it, else initials

**Endpoints** (Better Auth also exposes its own `/api/auth/*` routes for login, logout and OAuth callbacks.)

| Method | Path                                  | Who                                                             | Purpose                                                                                                         |
| ------ | ------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| GET    | `/me`                                 | any logged-in                                                   | Current user and role                                                                                           |
| PATCH  | `/me`                                 | any logged-in                                                   | Update name, phone                                                                                              |
| GET    | `/admin/staff`                        | super_admin                                                     | List staff                                                                                                      |
| POST   | `/admin/staff/invites`                | super_admin                                                     | Invite staff by email and role                                                                                  |
| PATCH  | `/admin/staff/:id`                    | super_admin                                                     | Change role or deactivate                                                                                       |
| GET    | `/admin/leads`                        | super_admin, admin (all); sales (assigned to them)              | List leads (filters, search, pagination)                                                                        |
| GET    | `/admin/leads/:id`                    | super_admin, admin; sales (own leads, else 404)                 | Lead detail with notes                                                                                          |
| PATCH  | `/admin/leads/:id`                    | super_admin, admin; sales (own leads, status only, no assignee) | Change status, assignee                                                                                         |
| POST   | `/admin/leads/:id/notes`              | super_admin, admin; sales (own leads)                           | Add a note                                                                                                      |
| GET    | `/admin/dashboard`                    | staff (sales: their own leads)                                  | Counts for the admin dashboard: new leads, open quotations, upcoming trip runs (zero until those modules exist) |
| GET    | `/public/staff-invites/:token`        | public                                                          | Check an invite (email, role, expired or not) before the person sets a password                                 |
| POST   | `/public/staff-invites/:token/accept` | public                                                          | Accept the invite: set name and password; the user gets the invited role                                        |

**Business rules**

- New sign-ups are `customer` by default. Only an accepted staff invite grants a staff role.
- Only `super_admin` invites staff or changes a role, including making someone an `admin` (decision 32).
- `sales` sees and manages only the leads assigned to them; `super_admin` and `admin` see every lead and assign; `operations` and `accounts` have no lead access (decision 32).
- The very first super admin is created by a seed script using an environment variable (never through the public sign-up).
- Deactivated users are rejected on every request.
- Only a `new` lead may be unassigned: moving a lead to any later status, or unassigning it while it stays past `new`, is refused (M2-08).

**Acceptance criteria**

- A customer calling any `/admin/*` endpoint gets 403
- A sales user cannot change staff roles
- A sales user gets 404 for a lead assigned to someone else and 403 when changing an assignee; operations and accounts get 403 on lead routes (M2-10)
- An admin can assign a lead but cannot list, invite or change staff
- Google and Facebook login create a `customer` user
- The first super admin can log in after seeding
