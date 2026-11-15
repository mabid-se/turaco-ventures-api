# M2-09 Admin role and lead visibility: requirements alignment (API)

Status: implemented
Repo: api
Related spec: web `M2-09-admin-role-requirements-alignment` (same decision, web side); web `M2-08-m2-mockups` (Decisions Q10 and Q11, where the owner made it); precedent `M0-09-requirements-alignment-with-web`
Drafted: November 16th, 2026
Approved: November 16th, 2026 (owner)
Implemented: November 16th, 2026
Revision 1 (owner, November 16th, 2026): also align vendor bank accounts (decision 33 in the API, web decision 30; built in API M3-01b) and the settled auth production setup (Render `BETTER_AUTH_URL` on the web origin since November 16th, 2026) in the requirements of both repos. See "Revision 1 evidence" under Test evidence.
Tests: n/a (documentation only; no code, schema, endpoint or test changes in this slice)

## Goal

Write the owner's decision of November 16th, 2026 into the API requirements and plan the code slice that builds it: a new `admin` role (a manager without the owner's powers), sales who see and manage only the leads assigned to them, assigning limited to `super_admin` and `admin`, and no lead access for `operations` and `accounts`.

## Non-goals

- No code, migration, permission or test change. They are the follow-up code slice `M2-10-admin-role-and-lead-visibility` (suggested id), specified separately after this spec.
- No change to the other roles' rights outside leads.

## Acceptance criteria

AC-1 Decision recorded
Given `docs/requirements-full.md` section 2 and `docs/reference/overview-and-decisions.md`
When the owner reads the decision table
Then both carry decision 32 (owner, November 16th, 2026; web decision 29) with the `admin` role and the lead visibility rule, and decision 29's lead part is marked as changed by 32 (operations keeps reading quotations, booking requests and reviews, but no longer reads leads).

AC-2 Permission matrix
Given section 7 of `docs/requirements-full.md` and `docs/reference/roles-and-permissions.md`
When the owner reads the matrix
Then it has an `admin` column as in this spec's Authorization behavior table, Leads reads "CRUD on leads assigned to them; cannot assign" for `sales` and "-" for `operations` and `accounts`, and the two files stay identical.

AC-3 Who grants the role
Given the same files and `docs/milestones/M2-auth-roles-and-staff.md`
When the owner looks for who can make someone an admin
Then they read that only `super_admin` invites or promotes an `admin` (an admin cannot change staff), and that staff accounts still come only from invites.

AC-4 M2 milestone and the code slice plan
Given `docs/milestones/M2-auth-roles-and-staff.md`
When the owner reads the suggested slices
Then it lists `M2-10-admin-role-and-lead-visibility`: `admin` in the `UserRole` enum (one migration) and in `ROLES`/`STAFF_ROLES`, the matrix row in `permissions.ts`, the staff invite and role-change role lists, assignees limited to `sales`, `admin` and `super_admin` (M2-08 rule kept), `GET /admin/leads` and `GET /admin/leads/:id` scoped to the assignee for `sales` (404 for someone else's lead), `PATCH /admin/leads/:id` refusing an assignee change from `sales` (403), no lead access for `operations` and `accounts`, and `GET /admin/dashboard` counting only the caller's leads for `sales`.

AC-5 Later milestones
Given the M3 to M6 milestone files
When a later slice is planned
Then each role-dependent endpoint table names `admin` where the matrix gives it access (content, vendors and trip runs read; quotations full in M4; booking requests like sales in M5; payments, expenses and reports read in M6), M4 says quotations follow the lead's assignee for `sales` (Q3) and new leads are assigned as Q4 decides (sales: to the creator; admins and super admin: unassigned or picked; website: unassigned), and M4's staff "add lead" requires the phone.

AC-6 Progress and reference
Given `docs/PROGRESS.md` and `docs/reference/database.md`
When the owner reads them
Then PROGRESS "Next" lists `M2-10-admin-role-and-lead-visibility` before the web's leads screens (web M2-08 round 3 and M2-05 wait for it), and `database.md` notes `admin` as a planned `UserRole` value (added by M2-10).

## Affected modules

- `docs/requirements-full.md`: section 2 (decision 32; note on 29), section 7 (matrix), section 9 (M2 and the role lines of M3 to M6).
- `docs/reference/overview-and-decisions.md`, `docs/reference/roles-and-permissions.md` (extracts, kept identical).
- `docs/milestones/M2-auth-roles-and-staff.md` and the role lines of `M3` to `M6`.
- `docs/reference/database.md` (planned enum value), `docs/PROGRESS.md`.
- Not touched: `src/`, `prisma/`, tests, `openapi.json`.

## API contract

Not applicable in this slice. Planned for M2-10: `admin` joins the `role` enum of `MeResponseDto`, the staff and invite DTOs and `list-staff-query`; `openapi.json` is exported again and the web syncs it.

## Data and transaction behavior

Not applicable: documentation only. Planned for M2-10: one migration adding `admin` to the `user_role` enum (`ALTER TYPE ... ADD VALUE`, no data change).

## Authorization behavior

The matrix this spec writes into section 7 and `roles-and-permissions.md` (C create, R read, U update, D archive or delete, - no access):

| Feature                                            | super_admin     | admin (new)   | sales                                             | operations                   | accounts | customer                            |
| -------------------------------------------------- | --------------- | ------------- | ------------------------------------------------- | ---------------------------- | -------- | ----------------------------------- |
| Staff and roles                                    | CRUD            | -             | -                                                 | -                            | -        | -                                   |
| Destinations, trips, hotels, vehicles              | CRUD            | R             | R                                                 | CRUD                         | R        | -                                   |
| Vendors and rates (`cost_price`: super_admin only) | CRUD            | R             | R                                                 | CRUD                         | R        | -                                   |
| Vendor bank accounts                               | RU              | -             | -                                                 | R                            | RU       | -                                   |
| Leads                                              | CRUD, assigns   | CRUD, assigns | CRUD on leads assigned to them; cannot assign     | -                            | -        | -                                   |
| Quotations                                         | CRUD            | CRUD          | CRUD on quotations of leads assigned to them (Q3) | R                            | R        | R (own only)                        |
| Booking requests                                   | CRUD            | CRU           | CRU                                               | CRU                          | R        | CR (own only)                       |
| Reviews                                            | CRUD (moderate) | RU (moderate) | RU (moderate)                                     | R                            | -        | CR (own); U and D own while pending |
| Trip runs                                          | CRUD            | R             | R                                                 | CRUD                         | R        | -                                   |
| Expenses                                           | CRUD            | R             | -                                                 | CRU (own entries; no delete) | CRUD     | -                                   |
| Payments                                           | CRUD            | R             | R                                                 | -                            | CRUD     | R (own only)                        |
| Reports                                            | R               | R             | -                                                 | R (trip level)               | R        | -                                   |
| Audit log                                          | R               | R             | -                                                 | -                            | -        | -                                   |

Only `super_admin` invites or promotes an `admin`.

## Error behavior

Not applicable: documentation only. Planned for M2-10: a sales user opening someone else's lead gets `404` (the lead is not in their scope, so its existence is not revealed); a sales user sending `assignedToId` gets `403`; operations and accounts get `403` on every lead route.

## Observability behavior

Not applicable: documentation only.

## Assumptions

- `admin` is a sixth role, not a flag on sales.
- Assignees stay `sales`, `admin` and `super_admin`.
- Operations keeps reading quotations, booking requests and reviews (decision 29 changes only for leads).

## Decisions (owner, November 16th, 2026)

- Q1 Reviews: admins moderate reviews like sales (RU, moderate).
- Q2 Audit log: admins read it too (R), with the super admin; nobody else.
- Q3 Quotations follow the lead: sales create, read, update and archive only the quotations of leads assigned to them; the super admin and admins see and manage all. Operations and accounts keep read access to quotations (unchanged).
- Q4 Who a new lead is assigned to: a lead added by sales is assigned to that sales person automatically (admins and the super admin can reassign it later); a lead added by an admin or the super admin starts unassigned, or they pick the assignee while adding it; a website lead (quote or contact form) starts unassigned until an admin or the super admin assigns it.

## Open questions

None. All answered on November 16th, 2026 (see Decisions).

## Test evidence

Tests: n/a (documentation only). Evidence when done: the changed files, `diff` of section 7 against `roles-and-permissions.md` (identical), decision 32 in both decision tables, and `npm run format:check` if the repo formats docs.

| AC   | Check                                                                                       |
| ---- | ------------------------------------------------------------------------------------------- |
| AC-1 | Decision 32 in section 2 and `overview-and-decisions.md`; note on 29                        |
| AC-2 | `admin` column and changed Leads row in section 7 and `roles-and-permissions.md`, identical |
| AC-3 | "Only super_admin invites or promotes an admin" in section 7 and the M2 milestone           |
| AC-4 | `M2-10-admin-role-and-lead-visibility` in the M2 milestone with the listed scope            |
| AC-5 | `admin` in the role lines of M3 to M6; Q3 and Q4 in M4; add-lead phone required             |
| AC-6 | PROGRESS Next; `database.md` planned enum value                                             |

Done (November 16th, 2026):

| AC   | Result                                                                                                                                                                                                                                                                                                                                                                                            |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1 | Decision 32 added after 31 in `requirements-full.md` section 2 and `reference/overview-and-decisions.md` (identical rows); decision 29 ends "Leads changed by decision 32: operations no longer reads leads." in both                                                                                                                                                                             |
| AC-2 | One section 7 written into `requirements-full.md` and `reference/roles-and-permissions.md` (`diff`: identical): the `admin` column, the new Leads and Quotations rows for `sales`, `-` for leads in `operations` and `accounts`. It also brings the vendor bank accounts row and its November 15th note (M3-01b) into `requirements-full.md`, where they were missing                             |
| AC-3 | Section 7 note of November 16th, 2026 (only `super_admin` invites or promotes an `admin`; `404` and `403` rules; assignees); M2 business rules and acceptance lines                                                                                                                                                                                                                               |
| AC-4 | M2 milestone: slices `M2-09` and `M2-10-admin-role-and-lead-visibility` with the scope listed in this spec; the lead and dashboard rows of the endpoint table name the roles                                                                                                                                                                                                                      |
| AC-5 | M3 "A sales or admin user can read"; M4 assignment line, `POST /admin/leads` (phone required, Q4), `/admin/staff/options` for `super_admin` and `admin`, the "Quotations follow their lead" rule; M5 booking requests, reviews and account matches with `admin`; M6 read rows with `admin`; M7 audit log read by `super_admin` and `admin`; each in `requirements-full.md` and its milestone file |
| AC-6 | `PROGRESS.md`: `M2-10` listed under M3 before `M3-02`, decision 32 under "Decisions and known issues", and the auth production check line updated (Render `BETTER_AUTH_URL` on the web origin since November 16th, 2026; what is still open); `reference/database.md` notes `admin` as a planned `user_role` value                                                                                |

Changed files: `docs/requirements-full.md`, `docs/reference/overview-and-decisions.md`, `docs/reference/roles-and-permissions.md`, `docs/reference/database.md`, `docs/milestones/M2` to `M7`, `docs/PROGRESS.md`. `npx prettier --check` on every changed Markdown file: "All matched files use Prettier code style!" Q2 also changed M7 (the audit log), which the spec's AC-5 did not list.

Revision 1 evidence (November 16th, 2026):

| Change                                                                                                                                                                                                            | Files                                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Decision 33 (vendor bank accounts, web decision 30) after 32, identical in both decision tables; the section 7 note now cites it                                                                                  | `requirements-full.md` sections 2 and 7, `reference/overview-and-decisions.md`, `reference/roles-and-permissions.md` (section 7 still identical) |
| M3: slice `M3-01b-vendor-bank-accounts`, the features line and a business rule with both routes and roles                                                                                                         | `milestones/M3-content-management.md`, `requirements-full.md` section 9                                                                          |
| Auth production settled: Render `BETTER_AUTH_URL` is the web origin; still open: the provider redirect URIs (web M2-02) and `render.yaml`                                                                         | `reference/open-items.md`, `requirements-full.md` section 14 (identical)                                                                         |
| Callback table (local with the web, local API only, production on the web origin), the explanation of why social sign-in starts on the website, the Facebook redirect list and the test command on the web origin | `reference/oauth-setup.md`                                                                                                                       |
| Local `BETTER_AUTH_URL=http://localhost:3000` with the web running, `4000` for the API alone                                                                                                                      | `reference/auth-email-setup.md`                                                                                                                  |
| Decision 33 line; the auth production line names what is now aligned and what is still open                                                                                                                       | `PROGRESS.md`                                                                                                                                    |

`npx prettier --check` on every changed Markdown file: "All matched files use Prettier code style!"
