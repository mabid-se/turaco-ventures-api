# M2-03 Staff invites and deactivation

Status: implemented
Approved: November 11th, 2026
Repo: api
Related spec: web `M2-01-auth-pages` (the `/accept-invite` page) and web `M2-06-staff-management` (the `/admin/staff` page)
Drafted: November 11th, 2026
Tests: first (unit + HTTP e2e), see Test evidence
Notes: `docs/specs/m2-03-staff-invites-and-deactivation.notes.md` (owner Q&A)

## Goal

Let the super admin bring staff into the system and take them out again: invite a person by email with a staff role, see and cancel outstanding invites, let the invited person accept and set their own name and password, list the staff, change a staff member's role, and deactivate (or reactivate) a staff member so they can no longer sign in.

## Non-goals

- No change to Better Auth's own routes (`/api/auth/*`); sign-up still always creates a `customer`.
- No promotion of an existing customer account to staff (decision 3).
- No `GET /admin/staff/options` (the assignee picker; M4-01).
- No `/me` or profile endpoints (M2-05) and no first super admin seed (M2-06).
- No deactivation of customer accounts through these endpoints.
- No audit log entries (M7); this slice writes one log line per change instead.
- No HTML email template; the invite email is plain text like the M2-01 emails.
- No hard delete of staff users; "remove" means deactivate.

## Acceptance criteria

- AC-1 Given a signed-in `super_admin`, when they `POST /admin/staff/invites` with `{ email, role }` and `role` is `super_admin`, `sales`, `operations` or `accounts`, then the response is `201` with the invite (`id`, `email`, `role`, `status: "pending"`, `expiresAt`, `createdAt`, `invitedBy`, `inviteUrl` starting with `WEB_URL` + `/accept-invite?token=`), one `staff_invite` row is stored with a hashed token and `expires_at` 7 days later, and one invite email is sent to that address containing the link and the expiry date written like `May 12th, 2026`.
- AC-2 Given a pending invite for an email, when the super admin invites the same email again, then the old invite is revoked (its link stops working), a new invite and email are created, and the response is `201`. Given an email that already belongs to a user (any role), then the response is `409 An account with this email already exists` and no invite or email is created. A `role` of `customer` or any unknown value is `400`.
- AC-3 Given a pending invite's token, when anyone calls `GET /public/staff-invites/:token`, then the response is `200` with `{ email, role, expiresAt, expired: false }`; after `expires_at` it is `200` with `expired: true`; for an unknown, revoked or already accepted token it is `404 This invite link is not valid`.
- AC-4 Given a pending, unexpired invite, when anyone calls `POST /public/staff-invites/:token/accept` with `{ name, password }`, then the response is `201` with `{ email, role }`, a user exists with that email, the invited role, `is_active = true` and `email_verified = true`, the invite is marked accepted, and the person can sign in through `POST /api/auth/sign-in/email` with that password straight away (no verification email is sent).
- AC-5 Given an invite, when accept is called after it expired, then the response is `409 This invite has expired. Ask for a new one.` and no user is created; when called a second time with the same token, or with a revoked or unknown token, then the response is `404 This invite link is not valid`; when called with a password shorter than 8 or longer than 128 characters or an empty name, then the response is `400` with field errors. Two simultaneous accepts of one token create exactly one user.
- AC-6 Given a signed-in `super_admin`, when they call `GET /admin/staff` (optional `page`, `pageSize`, `role`, `isActive`, `q`), then the response is `200` in the pagination shape with staff users only (never `customer`), each with `id`, `name`, `email`, `phone`, `role`, `isActive`, `createdAt`, sorted by name; `q` matches name or email (case-insensitive).
- AC-7 Given a signed-in `super_admin`, when they `PATCH /admin/staff/:id` with `{ role }` (a staff role) and/or `{ isActive }`, then the response is `200` with the updated staff member, and on the target's next request the new role applies (allowed or forbidden as the matrix says).
- AC-8 Given a staff member with a live session, when the super admin sets `isActive: false`, then every session of that user is deleted in the same transaction, the old cookie gets `401 Please sign in to continue` on its next request, and a new sign-in is refused. Setting `isActive: true` again lets them sign in.
- AC-9 Given the PATCH rules, then: the super admin changing their own role or deactivating themselves gets `409 You cannot change your own role or deactivate yourself`; any change that would leave no active `super_admin` gets `409 There must be at least one active super admin`; an `:id` that is unknown or belongs to a `customer` gets `404 Staff member not found`; `role: "customer"`, an empty body or a non-UUID `:id` gets `400`.
- AC-10 Given each of the five roles, when they call the five admin routes (`GET /admin/staff`, `PATCH /admin/staff/:id`, `GET /admin/staff/invites`, `POST /admin/staff/invites`, `DELETE /admin/staff/invites/:id`), then only `super_admin` is allowed and `sales`, `operations`, `accounts` and `customer` get `403`; signed out gets `401`. The two public invite routes answer without a cookie and are throttled.
- AC-11 Given the request log, when the public invite routes are called, then the logged path shows `/api/v1/public/staff-invites/[token]...` and never the token itself; no log line contains the invited email.
- AC-12 Given pending, expired, accepted and cancelled invites, when the super admin calls `GET /admin/staff/invites` (optional `page`, `pageSize`, `status`, `q`), then the response is `200` in the pagination shape with only the outstanding invites (`pending` and `expired`, never `accepted` or `revoked`), newest first, each with `id`, `email`, `role`, `status`, `expiresAt`, `createdAt` and `invitedBy` (`{ id, name }` or `null`), and never the token or link; `status=pending` or `status=expired` narrows the list; `q` matches the email.
- AC-13 Given an outstanding invite, when the super admin calls `DELETE /admin/staff/invites/:id`, then the response is `204`, `revoked_at` is set (the row is kept), the invite leaves the list, and its link answers `404 This invite link is not valid` on check and accept. Cancelling an already cancelled invite is also `204`; an accepted invite gets `409 This invite was already accepted`; an unknown id gets `404 Invite not found`; a non-UUID id gets `400`.

## Affected modules

- `src/staff/` (new feature module):
  - `staff.module.ts`
  - `admin-staff.controller.ts`: `GET /admin/staff`, `PATCH /admin/staff/:id`
  - `admin-staff-invites.controller.ts`: `GET /admin/staff/invites`, `POST /admin/staff/invites`, `DELETE /admin/staff/invites/:id` (a second controller keeps each under 150 lines; it is registered before `admin-staff.controller.ts` so `invites` is never read as an `:id`)
  - `public-staff-invites.controller.ts`: `GET /public/staff-invites/:token`, `POST /public/staff-invites/:token/accept`
  - `staff.service.ts` (list, update, deactivate) and `staff-invites.service.ts` (invite, list, cancel, check, accept), so each stays under 300 lines
  - `staff.logic.ts` + `staff.logic.spec.ts` (pure): invite status from `(invite, now)`, expiry date from `now`, email normalisation (trim, lowercase), the PATCH rule check (self change, last active super admin, customer target), the invite email text
  - `invite-token.ts`: create a random token and its SHA-256 hash (uses `node:crypto`, so it is not a logic file)
  - `dto/`: `CreateStaffInviteDto`, `CreatedStaffInviteResponseDto`, `ListStaffInvitesQueryDto`, `StaffInviteResponseDto`, `PublicStaffInviteResponseDto`, `AcceptStaffInviteDto`, `AcceptStaffInviteResponseDto`, `ListStaffQueryDto`, `StaffMemberResponseDto`, `UpdateStaffDto`
- `src/auth/auth-email.ts`: a third message kind `staff-invite` and `sendStaffInviteEmail()` (same Resend sender and test outbox).
- `src/auth/auth.service.ts`: exposes a `hashPassword(password)` helper that uses Better Auth's own password hasher, so accepted invites store passwords exactly as sign-up does.
- `src/auth/permissions.ts`: unchanged; uses `staff:read`, `staff:create`, `staff:update`, `staff:delete` from M2-02.
- `src/common/logging/logging.logic.ts`: hide the token segment of `/public/staff-invites/<token>` in the logged path.
- `src/config/`: new `WEB_URL` (see Configuration); `.env.example` documents it and `render.yaml` sets it to `https://turacoventures.vercel.app`.
- `src/app.module.ts`: import `StaffModule`.
- `prisma/schema.prisma` + migration `m2_03_staff_invites` (see Migration notes).
- `test/staff-admin.e2e-spec.ts`, `test/staff-invites.e2e-spec.ts` (new).
- `openapi.json`: regenerated (six new paths, seven operations).
- No new dependency.

## API contract

All paths are under `/api/v1`. Errors use the standard shape `{ statusCode, message, errors }`.

### `GET /admin/staff` (operationId `listStaff`, tag `Admin Staff`, `staff:read`)

Query: `page` (default 1), `pageSize` (default 20, max 50), `role` (`super_admin|sales|operations|accounts`), `isActive` (`true|false`), `q` (string, max 100).

`200`:

```json
{
  "data": [
    {
      "id": "uuid",
      "name": "Ayesha Khan",
      "email": "ayesha@example.com",
      "phone": "+923001234567",
      "role": "sales",
      "isActive": true,
      "createdAt": "2026-11-11T09:30:00.000Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

`phone` is `null` when not set. Errors: `400`, `401`, `403`.

### `POST /admin/staff/invites` (operationId `createStaffInvite`, `staff:create`)

Body: `{ "email": "ayesha@example.com", "role": "sales" }`. `email` must be a valid email (max 254); `role` is one of the four staff roles.

`201`:

```json
{
  "id": "uuid",
  "email": "ayesha@example.com",
  "role": "sales",
  "status": "pending",
  "expiresAt": "2026-11-18T09:30:00.000Z",
  "createdAt": "2026-11-11T09:30:00.000Z",
  "invitedBy": { "id": "uuid", "name": "Owner" },
  "inviteUrl": "https://turacoventures.vercel.app/accept-invite?token=<token>"
}
```

`inviteUrl` is returned only here, once, so the super admin can also share it on WhatsApp if the email does not arrive (decision 4). It is built from `WEB_URL` + `/accept-invite?token=`. It cannot be shown again later, because only a hash of the token is stored; to get a new link, invite the same email again. Errors: `400`, `401`, `403`, `409`.

### `GET /admin/staff/invites` (operationId `listStaffInvites`, tag `Admin Staff`, `staff:read`)

Query: `page` (default 1), `pageSize` (default 20, max 50), `status` (`pending|expired`; omitted means both), `q` (string, max 100; matches the email).

`200`:

```json
{
  "data": [
    {
      "id": "uuid",
      "email": "ayesha@example.com",
      "role": "sales",
      "status": "pending",
      "expiresAt": "2026-11-18T09:30:00.000Z",
      "createdAt": "2026-11-11T09:30:00.000Z",
      "invitedBy": { "id": "uuid", "name": "Owner" }
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

Sorted by `createdAt`, newest first. Accepted invites are not listed (the person is in `GET /admin/staff`); cancelled and replaced invites are not listed. `invitedBy` is `null` if the inviting user no longer exists. Errors: `400`, `401`, `403`.

### `DELETE /admin/staff/invites/:id` (operationId `cancelStaffInvite`, `staff:delete`)

`:id` is a UUID. `204` with no body. "Delete" here means cancel: the row stays with `revoked_at` set. Errors: `400`, `401`, `403`, `404`, `409`.

### `PATCH /admin/staff/:id` (operationId `updateStaff`, `staff:update`)

Body (at least one field): `{ "role": "operations" }`, `{ "isActive": false }` or both. `:id` is a UUID.

`200`: one `StaffMemberResponseDto` (same fields as a list row). Errors: `400`, `401`, `403`, `404`, `409`.

### `GET /public/staff-invites/:token` (operationId `getPublicStaffInvite`, tag `Public Staff Invites`, public)

`200`: `{ "email": "ayesha@example.com", "role": "sales", "expiresAt": "2026-11-18T09:30:00.000Z", "expired": false }`. Errors: `404`, `429`. Default throttle.

### `POST /public/staff-invites/:token/accept` (operationId `acceptStaffInvite`, public)

Body: `{ "name": "Ayesha Khan", "password": "Password123!" }`. `name` 1 to 100 characters after trimming; `password` 8 to 128 characters (Better Auth's defaults).

`201`: `{ "email": "ayesha@example.com", "role": "sales" }`. The person is not signed in by this call; the web sends them to `/login` (decision 5). Errors: `400`, `404`, `409`, `429`. Throttle `PUBLIC_FORM_THROTTLE` (5 per hour per IP).

### Configuration

`WEB_URL`: the public origin of the website, used only to build invite links (decision 1). Optional in development and test (defaults to `http://localhost:3000`), required in production. Validated as an `http(s)` URL; a trailing slash is removed. Production value: `https://turacoventures.vercel.app`, written directly in `render.yaml` (it is not a secret). When the site moves to its own domain, change this one value (and `CORS_ORIGINS`).

## Data and transaction behavior

New table `staff_invite` (model `StaffInvite`):

| Column             | Type                      | Notes                                                  |
| ------------------ | ------------------------- | ------------------------------------------------------ |
| `id`               | uuid, PK                  |                                                        |
| `email`            | text                      | stored trimmed and lowercased; index                   |
| `role`             | `user_role`               | never `customer` (checked by the DTO and the service)  |
| `token_hash`       | text, unique              | SHA-256 of the token; the token itself is never stored |
| `expires_at`       | timestamptz(3)            | `created_at` + 7 days                                  |
| `invited_by_id`    | uuid, FK `user`, nullable | `ON DELETE SET NULL`; index                            |
| `accepted_at`      | timestamptz(3), nullable  |                                                        |
| `accepted_user_id` | uuid, FK `user`, nullable | `ON DELETE SET NULL`; the user created on accept       |
| `revoked_at`       | timestamptz(3), nullable  | set when cancelled or replaced by a newer invite       |
| `created_at`       | timestamptz(3)            |                                                        |
| `updated_at`       | timestamptz(3)            |                                                        |

An invite's status is worked out, not stored: `accepted` if `accepted_at` is set, else `revoked` if `revoked_at` is set, else `expired` if `expires_at <= now`, else `pending`. The clock is passed into `staff.logic.ts`, so tests control time.

Transactions (a transaction means "all of these writes happen, or none do"):

- **Invite:** check no user has the email, revoke every pending invite for the email, insert the new invite. One transaction. The email is sent after the commit; a send failure is logged and does not undo the invite (the super admin still has `inviteUrl`).
- **Accept:** in one transaction, mark the invite accepted only if it is still pending and unexpired (`UPDATE ... WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at > now`; zero rows updated means someone else got there first, which returns `404`), create the `user` row (role from the invite, `email_verified = true`, `is_active = true`) and the `account` row (`provider_id = 'credential'`, `account_id = user id`, password hashed with Better Auth's hasher). A unique-email clash (someone signed up as a customer meanwhile) rolls everything back and returns `409 An account with this email already exists`.
- **List invites:** one read of rows with `accepted_at IS NULL AND revoked_at IS NULL`, split into `pending` (`expires_at > now`) and `expired` (`expires_at <= now`) by the `status` filter, joined to the inviting user's name.
- **Cancel invite:** one conditional update `SET revoked_at = now WHERE id = :id AND accepted_at IS NULL AND revoked_at IS NULL`. Zero rows updated: re-read the row to tell "unknown" (`404`), "already accepted" (`409`) and "already cancelled" (`204`) apart. A cancel and an accept racing on the same invite cannot both win, because both updates require `accepted_at IS NULL AND revoked_at IS NULL`.
- **Update staff:** in one transaction, load the target, count active super admins, apply the PATCH rule check from `staff.logic.ts`, update `role`/`is_active`, and when `is_active` becomes `false` delete all of the user's `session` rows.

No soft delete: users are deactivated, not deleted, and invites keep their history through `accepted_at`/`revoked_at`. No sequence numbers.

## Authorization behavior

- `GET /admin/staff` and `GET /admin/staff/invites`: `@RequirePermission('staff:read')`. `POST /admin/staff/invites`: `staff:create`. `PATCH /admin/staff/:id`: `staff:update`. `DELETE /admin/staff/invites/:id`: `staff:delete`. In the M2-02 matrix all four keys belong to `super_admin` only.
- `super_admin`: allowed on all five admin routes. `sales`, `operations`, `accounts`: `403` on all five. `customer`: `403` on all five. Signed out: `401`.
- The acting super admin's id comes from `@CurrentUser()` (for `invited_by_id` and the self-change rule), never from the request body.
- The two `/public/staff-invites/*` routes are public: no cookie needed, protected by the secret token (32 random bytes, so it cannot be guessed) and throttling. No Turnstile, because a valid token is required anyway.
- Only an accepted invite grants a staff role; `PATCH` can move a staff member between staff roles but never to or from `customer`.
- The route audit test from M2-02 covers the new `/admin/staff*` routes automatically.

## Error behavior

| Status | Message                                                      | When                                                                    |
| ------ | ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| 400    | standard validation message with field errors                | bad email, unknown or `customer` role, empty PATCH body, short password |
| 401    | `Please sign in to continue` / `Your account is deactivated` | admin routes without a valid session (from M2-02)                       |
| 403    | `You do not have permission to do this`                      | non-super-admin on admin routes                                         |
| 404    | `Staff member not found`                                     | PATCH on an unknown id or a customer's id                               |
| 404    | `This invite link is not valid`                              | unknown, revoked or accepted token (check or accept)                    |
| 404    | `Invite not found`                                           | cancel with an unknown invite id                                        |
| 409    | `This invite was already accepted`                           | cancel an accepted invite (deactivate the staff member instead)         |
| 409    | `An account with this email already exists`                  | invite or accept for an email that already has a user                   |
| 409    | `This invite has expired. Ask for a new one.`                | accept after `expires_at`                                               |
| 409    | `You cannot change your own role or deactivate yourself`     | super admin PATCHes their own id with a role or `isActive: false`       |
| 409    | `There must be at least one active super admin`              | change would leave zero active super admins                             |
| 429    | `Too many requests`                                          | throttle on public invite routes                                        |

Messages never reveal whether an unknown token was close to a real one, and never include the token.

## Observability behavior

- The request log keeps its one line per request; for `/public/staff-invites/<token>` paths the token segment is replaced by `[token]` (AC-11).
- One `log` line per change, ids only: `Staff invite created inviteId=<uuid> role=<role> invitedBy=<uuid>`, `Staff invite accepted inviteId=<uuid> userId=<uuid>`, `Staff invite cancelled inviteId=<uuid> by=<uuid>`, `Staff updated userId=<uuid> role=<old>-><new> isActive=<old>-><new> by=<uuid> sessionsRevoked=<n>`. No email, name, password, token or link.
- Invite email send failure: one `error` line `Auth email failed to send (staff-invite)` (existing sender behavior).
- No audit log table entry yet (M7 will add `audit-log` entries for these same events).

## Migration notes

- Name: `m2_03_staff_invites`.
- Impact: additive only. Creates table `staff_invite` with two nullable foreign keys to `user` (`ON DELETE SET NULL`), a unique index on `token_hash` and indexes on `email`, `invited_by_id`, `accepted_user_id` and `created_at` (the invites list sorts by it). No existing table or row changes, so it is safe to apply on a database with data.
- `User` gains two back-relations in the Prisma schema only (no column change).

## Assumptions

- The email is lowercased and trimmed everywhere, so `Ayesha@Example.com` and `ayesha@example.com` are the same person.
- Accepting an invite counts as email verification, because the person proved they own the inbox by opening the link.
- Role changes take effect on the target's next request without revoking sessions, because the M2-02 guard reads the role from the database on every request. Only deactivation deletes sessions.
- The invite email uses the existing Resend sender. In local development Resend's sandbox only delivers to the account owner, so `inviteUrl` in the response is how the owner tests the flow end to end.

## Decisions (November 11th, 2026)

1. **Invite links use a new `WEB_URL` setting.** Production is `https://turacoventures.vercel.app` for the next few months; locally it defaults to `http://localhost:3000` (owner).
2. **Invite links expire after 7 days** (owner).
3. **An email that already has an account (customer or staff) is refused** with `409 An account with this email already exists`, on invite and on accept. Customer accounts are never upgraded to staff (owner).
4. **`inviteUrl` is returned once** in the `201` invite response, so the super admin can share it on WhatsApp if the email does not arrive (owner).
5. **Accept does not sign the person in.** The web sends them to `/login` (owner).
6. **A super admin may invite another `super_admin`** (owner).
7. **The super admin can see outstanding invites and cancel them** in this slice: `GET /admin/staff/invites` and `DELETE /admin/staff/invites/:id` (AC-12, AC-13) (owner).

## Open questions

None. All seven questions from the first draft are answered above.

## Test evidence

Plan (red and green results are added during Prompt B):

| AC    | Level      | File                                       | Test name                                                                                                                   |
| ----- | ---------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| AC-1  | Unit       | `src/staff/staff.logic.spec.ts`            | `inviteExpiry is 7 days after now`; `inviteEmailText shows the expiry as May 12th, 2026`                                    |
| AC-1  | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-1 super admin invites a sales user; row hashed, email sent with link`                                                   |
| AC-2  | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-2 re-invite revokes the old link`; `AC-2 409 when the email has an account`; `AC-2 400 for customer role`               |
| AC-3  | Unit       | `src/staff/staff.logic.spec.ts`            | `inviteStatus returns pending, expired, accepted or revoked` (table-driven)                                                 |
| AC-3  | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-3 check returns the invite, expired flag and 404 for unusable tokens`                                                   |
| AC-4  | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-4 accept creates a verified staff user who can sign in`                                                                 |
| AC-5  | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-5 409 when expired`; `AC-5 404 on second accept`; `AC-5 400 for bad input`; `AC-5 two parallel accepts create one user` |
| AC-6  | HTTP (e2e) | `test/staff-admin.e2e-spec.ts`             | `AC-6 lists staff only, paginated, filtered and searched`                                                                   |
| AC-7  | HTTP (e2e) | `test/staff-admin.e2e-spec.ts`             | `AC-7 role change applies on the next request`                                                                              |
| AC-8  | HTTP (e2e) | `test/staff-admin.e2e-spec.ts`             | `AC-8 deactivate revokes sessions and blocks sign-in; reactivate allows it`                                                 |
| AC-9  | Unit       | `src/staff/staff.logic.spec.ts`            | `checkStaffChange refuses self change, last super admin and customer targets` (table-driven)                                |
| AC-9  | HTTP (e2e) | `test/staff-admin.e2e-spec.ts`             | `AC-9 PATCH returns 409, 404 and 400 for the guarded cases`                                                                 |
| AC-10 | HTTP (e2e) | `test/staff-admin.e2e-spec.ts`             | `AC-10 super_admin is allowed and every other role is forbidden on all five routes` (5 routes x 5 roles)                    |
| AC-10 | HTTP (e2e) | `test/staff-admin.e2e-spec.ts`             | `AC-10 signed out gets 401 on all five admin staff routes`                                                                  |
| AC-10 | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-10 public invite routes answer without a cookie and return 429 when throttled`                                          |
| AC-11 | Unit       | `src/common/logging/logging.logic.spec.ts` | `hides the staff invite token in the logged path`                                                                           |
| AC-12 | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-12 lists only pending and expired invites, newest first, without token or link` (includes the `status` and `q` filters) |
| AC-13 | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-13 cancel hides the invite and kills its link`; `AC-13 cancel twice is 204`; `AC-13 409 for accepted, 404 for unknown`  |
| AC-13 | HTTP (e2e) | `test/staff-invites.e2e-spec.ts`           | `AC-13 a racing cancel and accept leave exactly one winner`                                                                 |

Time is controlled with a fake clock in the logic tests and by setting `expires_at` in the past through the test Prisma client in the HTTP tests. The invite email is read from the test outbox in `auth-email.ts`; nothing is sent over the network.

### Results

Red (before the code existed):

- Unit: `npx vitest run src/staff/staff.logic.spec.ts src/common/logging/logging.logic.spec.ts src/config/config.logic.spec.ts` -> 6 failed. Four `WEB_URL` config tests (`expected 'undefined' to contain '- WEB_URL: ...'`), one log-masking test (the token stayed in the path), and `src/staff/staff.logic.spec.ts` failed to load because `./staff.logic.js` did not exist.
- HTTP: `npx vitest run --config ./vitest.config.e2e.ts test/staff-invites.e2e-spec.ts` -> 16 failed, every one `expected 404 to be 201` from `POST /api/v1/admin/staff/invites` (the routes did not exist yet). `test/staff-admin.e2e-spec.ts` was written in the same step and had the same red state.

Green (after migration `m2_03_staff_invites` and the module):

- Unit: the same three files -> 42 passed.
- Targeted HTTP: `test/staff-invites.e2e-spec.ts`, `test/staff-admin.e2e-spec.ts` and `test/route-permissions.e2e-spec.ts` -> 23 passed.
- Full gate: `npm test` -> unit passed, then 15 e2e files / 187 tests passed. `npm run lint`, `npm run typecheck` and `npm run format:check` are clean, and `npm run openapi:export` regenerated `openapi.json`.

The route audit in `test/route-permissions.e2e-spec.ts` gained the five new `/api/v1/admin/staff*` paths, as this spec expects. One race test (`AC-5 two parallel accepts create one user`) returned a `500` once under full-suite load; `accept` now retries a Prisma write conflict (`P2034`/`P2028`) once, and the retry answers `404` like any lost race. It has been green in every run since.
