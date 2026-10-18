# M2 - Authentication, roles and staff

| Field | Value |
|---|---|
| Repo | `turaco-api` |
| Previous milestone | M1 |
| Counterpart | `turaco-web` milestone M2 (this repo goes first: build the endpoint and export `openapi.json`) |
| Standards | `docs/STANDARDS.md` |
| Also read | `docs/reference/roles-and-permissions.md`, `docs/reference/api-conventions.md`, `docs/reference/database.md` |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M2-01-better-auth-setup`: email, Google, Facebook, verification, reset
- `M2-02-roles-guard-and-permissions`: @Roles, permissions.ts, test helper per role
- `M2-03-staff-invites-and-deactivation`
- `M2-04-leads-inbox-endpoints`
- `M2-05-profile-endpoints`
- `M2-06-first-super-admin-seed`

---

**Goal:** Secure login, role checks, staff management and a leads inbox for staff.

**Features covered**
- Better Auth: email + password, Google, Facebook; email verification and password reset
- `role` on users; `RolesGuard` and `@Roles()` decorator; permissions file (section 7)
- Staff invitations: super admin invites by email with a role; invite expires
- Deactivate a staff user (cannot log in)
- Leads inbox endpoints (read, status change, notes)
- User profile endpoints

**Endpoints** (Better Auth also exposes its own `/api/auth/*` routes for login, logout and OAuth callbacks.)

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/me` | any logged-in | Current user and role |
| PATCH | `/me` | any logged-in | Update name, phone |
| GET | `/admin/staff` | super_admin | List staff |
| POST | `/admin/staff/invites` | super_admin | Invite staff by email and role |
| PATCH | `/admin/staff/:id` | super_admin | Change role or deactivate |
| GET | `/admin/leads` | staff (see matrix) | List leads (filters, search, pagination) |
| GET | `/admin/leads/:id` | staff | Lead detail with notes |
| PATCH | `/admin/leads/:id` | sales, super_admin | Change status, assignee |
| POST | `/admin/leads/:id/notes` | sales, super_admin | Add a note |

**Business rules**
- New sign-ups are `customer` by default. Only an accepted staff invite grants a staff role.
- The very first super admin is created by a seed script using an environment variable (never through the public sign-up).
- Deactivated users are rejected on every request.

**Acceptance criteria**
- A customer calling any `/admin/*` endpoint gets 403
- A sales user cannot change staff roles
- Google and Facebook login create a `customer` user
- The first super admin can log in after seeding
