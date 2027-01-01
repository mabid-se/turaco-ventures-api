# M2 - Authentication, roles and staff

| Field              | Value                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| Repo               | `turaco-api`                                                                                                 |
| State              | Built and live                                                                                               |
| Previous milestone | M1                                                                                                           |
| Counterpart        | `turaco-web` milestone M2 (this repo goes first: build the endpoint and export `openapi.json`)               |
| Standards          | `docs/STANDARDS.md`                                                                                          |
| Also read          | `docs/reference/roles-and-permissions.md`, `docs/reference/api-conventions.md`, `docs/reference/database.md` |

> Section numbers below are explained in `docs/milestones/README.md`.
> Every task in this milestone starts with an approved spec (`docs/specs/<milestone>/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Slices

All built and merged. Open hand checks are in `docs/PROGRESS.md`.

- [M2-01](../specs/M2/M2-01-better-auth-setup.spec.md): Better Auth setup
- [M2-02](../specs/M2/M2-02-roles-guard-and-permissions.spec.md): Roles guard and permissions
- [M2-03](../specs/M2/M2-03-staff-invites-and-deactivation.spec.md): Staff invites and deactivation
- [M2-04](../specs/M2/M2-04-leads-inbox-endpoints.spec.md): Leads inbox endpoints
- [M2-05](../specs/M2/M2-05-profile-endpoints.spec.md): Profile endpoints
- [M2-06](../specs/M2/M2-06-first-super-admin-seed.spec.md): First super admin seed
- [M2-07](../specs/M2/M2-07-admin-dashboard-counts.spec.md): Admin dashboard counts
- [M2-08](../specs/M2/M2-08-lead-assignee-required.spec.md): Lead assignee required after new
- [M2-09](../specs/M2/M2-09-admin-role-requirements-alignment.spec.md): Admin role and lead visibility: requirements alignment (API)
- [M2-10](../specs/M2/M2-10-admin-role-and-lead-visibility.spec.md): Admin role and lead visibility
- [M2-11](../specs/M2/M2-11-gmail-api-auth-email.spec.md): Auth emails through the Gmail API
- [M2-12](../specs/M2/M2-12-client-ip-behind-proxies.spec.md): Client IP behind the Vercel rewrite and Render's proxy
- [M2-13](../specs/M2/M2-13-leads-inbox-support.spec.md): Leads inbox support
- [M2-14](../specs/M2/M2-14-profile-fields-and-avatars.spec.md): Profile fields and avatars
- [M2-15](../specs/M2/M2-15-staff-search-by-phone.spec.md): Staff search by phone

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
