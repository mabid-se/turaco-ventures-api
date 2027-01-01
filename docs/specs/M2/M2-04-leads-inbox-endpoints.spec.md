# M2-04 Leads inbox endpoints

Status: implemented
Approved: November 12th, 2026
Repo: api
Related spec: web `M2-05-website-leads-inbox` (the `/admin/leads` and `/admin/leads/[id]` pages)
Drafted: November 12th, 2026
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Give staff a leads inbox: list the leads that came in through the website (and, later, every other source) with filters, search and pagination; open one lead with everything the visitor sent plus its notes; let sales and the super admin change a lead's status and assignee and add notes.

## Non-goals

- No manual lead creation (`POST /admin/leads`), no category or trip filters and no activity timeline beyond notes (M4-01).
- No `GET /admin/staff/options` assignee picker (M4-01). Until then the web can only offer "assign to me" and "unassign"; the API accepts any eligible user id already.
- No editing of the visitor's own fields (name, phone, dates, items); staff change only `status` and `assignedToId`.
- No editing or deleting notes, and no archiving (soft delete) of leads through the API.
- No quotation data on a lead, and no automatic move to `quoted` (M4, when quotations exist).
- No lead-to-account matching (`GET /admin/leads/:id/account-matches`, M5).
- No per-status counts for tabs or the dashboard (M2-07 `GET /admin/dashboard`).
- No audit log table entries (M7); this slice writes one log line per change instead.
- No change to the public quote-request or contact request and response shapes (M1-04/M1-05). Only the list of statuses that count as "open" in their duplicate check changes (AC-12).

## Acceptance criteria

- AC-1 Given leads in the database (some soft-deleted), when a signed-in staff member with `leads:read` calls `GET /admin/leads`, then the response is `200` in the pagination shape (`data`, `meta: { page, pageSize, total }`), newest `createdAt` first, soft-deleted leads never appear, `pageSize` defaults to 20 and is capped at 50, and each row has the list fields in the API contract.
- AC-2 Given leads with different statuses, sources, request types and assignees, when the list is called with `status` (one or more values, for example `?status=new&status=quoted`), `source`, `requestType` or `assignee` (`me`, `none` or a user UUID), then only matching leads are returned and `meta.total` counts only them. Several `status` values mean "any of these"; different filters combine with AND. An unknown enum value or an `assignee` that is not `me`, `none` or a UUID is `400`.
- AC-3 Given leads named "Ayesha Khan" (`+923001234567`, `ayesha@example.com`) and "Bilal Ahmed", when the list is called with `q=ayesha`, `q=EXAMPLE.com`, `q=0300 1234567` or `q=3001234`, then Ayesha's lead is returned and Bilal's is not; `q` matches name and email case-insensitively and matches the phone by its digits (spaces, dashes, `+` and leading zeros in `q` are ignored). `q` longer than 100 characters is `400`.
- AC-4 Given a website trip lead with a departure, a hotel item (with room type) and a vehicle item, a linked customer account, an assignee, one system note and one staff note, when staff call `GET /admin/leads/:id`, then the response is `200` with every lead field in the API contract, `trip`, `departure`, `destination`, `items` with hotel, room type and vehicle names (shown even if that content is later unpublished or archived), `account`, `assignedTo`, and `notes` oldest first with `author: null` for the system note and `{ id, name }` for the staff note. Soft-deleted items and notes are not shown.
- AC-5 Given an unknown or soft-deleted lead id, when staff call `GET`, `PATCH` or `POST .../notes` on it, then the response is `404 Lead not found`; a non-UUID `:id` is `400`.
- AC-6 Given a lead in any status, when a `sales` or `super_admin` user calls `PATCH /admin/leads/:id` with `{ status }` (any of `new`, `in_discussion`, `quoted`, `postponed`, `confirmed`, `no_response`, `not_interested`, `cancelled`, `invalid`), then the response is `200` with the updated lead detail, the row is changed, and one history note is added with the acting user as author and the text `Status changed from New to In discussion` (status labels in sentence case: New, In discussion, Quoted, Postponed, Confirmed, No response, Not interested, Cancelled, Invalid). Sending the current value is also `200` and adds no note. An empty body or unknown status is `400`.
- AC-7 Given an active `sales` or `super_admin` user, when `PATCH /admin/leads/:id` sends `{ assignedToId: <their id> }`, then the response is `200` with `assignedTo: { id, name }`; `{ assignedToId: null }` unassigns. Each real change adds one history note with the acting user as author: `Assigned to Bilal Ahmed`, `Reassigned from Bilal Ahmed to Sara Malik` or `Unassigned from Bilal Ahmed`. An id that is unknown, a `customer`, an `operations` or `accounts` user, or a deactivated user is `400` with a field error on `assignedToId` ("Choose an active sales or super admin user") and nothing changes. `status` and `assignedToId` may be sent together; both changes and both notes are saved, or nothing is.
- AC-8 Given a lead, when a `sales` or `super_admin` user calls `POST /admin/leads/:id/notes` with `{ text }`, then the response is `201` with the note (`id`, `text` trimmed, `author` = the signed-in user, `createdAt`), and the note appears last in the lead detail. `text` that is empty after trimming or longer than 2000 characters is `400`; an `authorId` in the body is ignored (the author always comes from the session).
- AC-9 Given each of the five roles, when they call the four routes, then: `GET /admin/leads` and `GET /admin/leads/:id` are allowed for `super_admin`, `sales`, `operations` and `accounts`; `PATCH /admin/leads/:id` and `POST /admin/leads/:id/notes` are allowed only for `super_admin` and `sales`; every other role/route pair is `403`, and signed out is `401` on all four.
- AC-10 Given a status change, an assignee change or a new note, then the API writes one log line with ids and enum values only (lead id, acting user id, old and new status, old and new assignee id, note id), and no log line contains a lead's name, phone, email or note text.
- AC-11 Given leads from different cities, for different destinations and with different created and travel dates, when the list is called with `city`, `destination`, `createdFrom`/`createdTo` or `travelFrom`/`travelTo`, then: `city=lahore` returns leads whose city contains "lahore" (any case); `destination=naran` returns leads whose linked destination, the linked trip's destinations, a chosen hotel's destination or the typed destination text contains "naran" (any case); `createdFrom=2026-11-01&createdTo=2026-11-30` returns leads created on those Pakistan calendar days, both ends included (a lead created at `2026-11-30T20:00:00Z`, which is December 1st in Pakistan, is not included); `travelFrom`/`travelTo` returns leads whose travel start date falls in the range, both ends included, and never leads without a travel date. A date that is not `YYYY-MM-DD`, or a `from` later than its `to`, is `400`.
- AC-12 Given an existing website quote lead with the same phone, request type, trip and start date as a new quote request, when the visitor sends that request, then it is refused with `409` (as in M1-04) while the existing lead is `new`, `in_discussion`, `quoted` or `postponed`, and it is accepted as a new lead (`201`) while the existing lead is `confirmed`, `no_response`, `not_interested`, `cancelled` or `invalid`.

## Affected modules

- `src/leads/` (new feature module, staff side; the public side stays in `src/public/leads/`):
  - `leads.module.ts` (imports `AuthModule` for the guard)
  - `admin-leads.controller.ts`: the four routes below
  - `leads.service.ts`: list, detail, update, add note
  - `lead.mapper.ts`: Prisma rows to response DTOs (keeps the service under 300 lines)
  - `leads.logic.ts` + `leads.logic.spec.ts` (pure): phone digits from `q`, a Pakistan calendar day range to UTC start and end times (Pakistan is UTC+5 all year), the from-before-to date check, the `assignee` filter (`me` / `none` / UUID to "any, none or this user"), the assignee eligibility check (active and holds `leads:update`, using `hasPermission` from `permissions.ts`, so no role name is written here), note text trimming, the history note texts for a status or assignee change, and the PATCH change summary for the log line
  - `dto/`: `ListLeadsQueryDto`, `LeadListItemDto`, `LeadListResponseDto`, `LeadDetailResponseDto` (with small nested DTOs for trip, departure, destination, item, person and note), `UpdateLeadDto`, `CreateLeadNoteDto`, `LeadNoteResponseDto`
- `src/app.module.ts`: import `LeadsModule`.
- `src/public/leads/lead-duplicates.service.ts`: `OPEN_LEAD_STATUSES` becomes `new`, `in_discussion`, `quoted`, `postponed` (owner OK, decision 5). `test/public-lead-capture.e2e-spec.ts`: the M1-04 test that uses a `won` lead switches to `confirmed`, plus the AC-12 cases.
- Docs that list the statuses: `docs/requirements-full.md` (section 6 and the M1/M4 rules), `docs/reference/database.md`, `docs/reference/public-form-setup.md`, `docs/milestones/M1-public-api-and-lead-capture.md` and `docs/milestones/M4-leads-and-quotations.md` ("move to `quoted` if it was `new` or `in_discussion`").
- `src/auth/permissions.ts`: unchanged; uses `leads:read` and `leads:update` from M2-02.
- `PaginationMetaDto` from `src/public/destinations/dto/public-destination-response.dto.ts` is reused for `meta` (no copy).
- `prisma/schema.prisma` + migration `m2_04_lead_statuses_and_indexes` (new status list and indexes; see Migration notes).
- `test/leads-admin.e2e-spec.ts` (new). The route audit in `test/route-permissions.e2e-spec.ts` picks up the four `/admin/leads*` routes automatically.
- `openapi.json`: regenerated (three new paths, four operations).
- No new dependency.

## API contract

All paths are under `/api/v1`, tag `Admin Leads`. Errors use the standard shape `{ statusCode, message, errors }`. Dates follow section 8: timestamps are UTC ISO strings; `travelStartDate`, `travelEndDate` and `departure.startDate` are `YYYY-MM-DD`.

### `GET /admin/leads` (operationId `listLeads`, `leads:read`)

Query:

| Param         | Type                                                                                                | Notes                                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `page`        | int >= 1                                                                                            | default 1                                                                                                                                                         |
| `pageSize`    | int 1 to 50                                                                                         | default 20                                                                                                                                                        |
| `status`      | `new\|in_discussion\|quoted\|postponed\|confirmed\|no_response\|not_interested\|cancelled\|invalid` | one or more (repeat the param); any of them matches                                                                                                               |
| `source`      | `website\|whatsapp\|call\|walk_in\|facebook\|instagram`                                             | one value                                                                                                                                                         |
| `requestType` | `trip\|hotel\|transport\|general`                                                                   | one value                                                                                                                                                         |
| `assignee`    | `me`, `none` or a user UUID                                                                         | `me` is the signed-in user; `none` is unassigned leads                                                                                                            |
| `q`           | string, max 100                                                                                     | name or email (case-insensitive, contains) or phone digits (contains)                                                                                             |
| `city`        | string, max 100                                                                                     | the lead's own city (where the customer lives), contains, any case                                                                                                |
| `destination` | string, max 100                                                                                     | where they want to go: linked destination name, the trip's destination names, a chosen hotel's destination name or the typed destination text; contains, any case |
| `createdFrom` | `YYYY-MM-DD`                                                                                        | lead received on or after this Pakistan day                                                                                                                       |
| `createdTo`   | `YYYY-MM-DD`                                                                                        | lead received on or before this Pakistan day                                                                                                                      |
| `travelFrom`  | `YYYY-MM-DD`                                                                                        | travel start date on or after this day                                                                                                                            |
| `travelTo`    | `YYYY-MM-DD`                                                                                        | travel start date on or before this day                                                                                                                           |

`200`:

```json
{
  "data": [
    {
      "id": "uuid",
      "name": "Ayesha Khan",
      "phone": "+923001234567",
      "preferredContact": "whatsapp",
      "requestType": "trip",
      "source": "website",
      "status": "new",
      "city": "Lahore",
      "trip": { "id": "uuid", "title": "Naran Kaghan 5 Days", "slug": "naran-kaghan-5-days" },
      "destination": null,
      "destinationText": null,
      "travelStartDate": "2026-12-04",
      "adults": 2,
      "children": 1,
      "assignedTo": null,
      "createdAt": "2026-11-12T09:30:00.000Z"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 1 }
}
```

`city`, `trip`, `destination`, `destinationText`, `travelStartDate` and `assignedTo` are `null` when not set; `destination` is `{ id, name, slug }`; `assignedTo` is `{ id, name }`. Sorted by `createdAt` descending, then `id`. Errors: `400`, `401`, `403`.

### `GET /admin/leads/:id` (operationId `getLead`, `leads:read`)

`200`:

```json
{
  "id": "uuid",
  "name": "Ayesha Khan",
  "phone": "+923001234567",
  "preferredContact": "whatsapp",
  "email": "ayesha@example.com",
  "city": "Lahore",
  "requestType": "trip",
  "source": "website",
  "status": "in_discussion",
  "category": "families",
  "trip": { "id": "uuid", "title": "Naran Kaghan 5 Days", "slug": "naran-kaghan-5-days" },
  "departure": { "id": "uuid", "startDate": "2026-12-04" },
  "destination": null,
  "destinationText": null,
  "startCity": "Lahore",
  "travelStartDate": "2026-12-04",
  "travelEndDate": "2026-12-08",
  "days": 5,
  "adults": 2,
  "children": 1,
  "message": "We need a vegetarian meal option.",
  "items": [
    {
      "id": "uuid",
      "kind": "hotel",
      "hotel": { "id": "uuid", "name": "Pine Park Shogran" },
      "roomType": { "id": "uuid", "name": "Deluxe Double" },
      "rooms": 2,
      "vehicle": null,
      "vehicles": null
    }
  ],
  "account": { "id": "uuid", "name": "Ayesha Khan", "email": "ayesha@example.com" },
  "assignedTo": { "id": "uuid", "name": "Bilal (Sales)" },
  "notes": [
    {
      "id": "uuid",
      "text": "The customer sent the same request again on November 12th, 2026",
      "author": null,
      "createdAt": "2026-11-12T10:00:00.000Z"
    }
  ],
  "createdAt": "2026-11-12T09:30:00.000Z",
  "updatedAt": "2026-11-12T10:05:00.000Z"
}
```

Every nullable column is `null` when empty. `message` is the visitor's own text from the form (the `lead.notes` column, renamed so it is not confused with staff `notes`). `account` is the customer account the lead is linked to (`user_id`), else `null`. `notes` are oldest first; `author: null` means a system note. Errors: `400`, `401`, `403`, `404`.

### `PATCH /admin/leads/:id` (operationId `updateLead`, `leads:update`)

Body (at least one field): `{ "status": "in_discussion" }`, `{ "assignedToId": "uuid" }`, `{ "assignedToId": null }` or `{ "status": "in_discussion", "assignedToId": "uuid" }`.

`200`: the same `LeadDetailResponseDto` as `GET /admin/leads/:id`, so the web can replace the page data in one step. Errors: `400`, `401`, `403`, `404`.

### `POST /admin/leads/:id/notes` (operationId `createLeadNote`, `leads:update`)

Body: `{ "text": "Called, will confirm dates tomorrow." }`. `text` is trimmed, then must be 1 to 2000 characters.

`201`: `{ "id": "uuid", "text": "Called, will confirm dates tomorrow.", "author": { "id": "uuid", "name": "Bilal (Sales)" }, "createdAt": "2026-11-12T10:05:00.000Z" }`. Errors: `400`, `401`, `403`, `404`.

## Data and transaction behavior

- Tables read: `lead`, `lead_item`, `lead_note`, `user`, `trip`, `departure`, `destination`, `hotel`, `hotel_room_type`, `vehicle`. Tables written: `lead` (`status`, `assigned_to_id`, `updated_at`) and `lead_note` (insert: staff notes and history notes).
- Every read filters `lead.deleted_at IS NULL`; items and notes filter their own `deleted_at IS NULL`. Linked trips, hotels and vehicles are shown whatever their publish or archive state, because staff need to see what the visitor asked for.
- List: one `count` and one `findMany` with the same `where`, run together in one read transaction so `total` and `data` agree. Search uses `ILIKE` on `name` and `email`; the phone part uses the digits from `q` (non-digits removed, leading zeros removed, at least 4 digits, else the phone is not searched) with `phone LIKE '%<digits>%'`. `city` uses `ILIKE` on `lead.city`. `destination` uses `ILIKE` on the linked destination's name, the names of the linked trip's destinations (`trip_destination`), the destination names of chosen hotels (`lead_item` → `hotel` → `destination`) and `destination_text`, any one of them matching. `createdFrom`/`createdTo` become UTC times in `leads.logic.ts` (Pakistan midnight is 19:00 UTC the day before) and filter `created_at`; `travelFrom`/`travelTo` filter the date-only `travel_start_date` directly (it already has an index).
- Update: the assignee check (user exists, `is_active = true`, role holds `leads:update`) the `UPDATE` of `status` and/or `assigned_to_id`, and the history notes for what changed run in one transaction, so a user deactivated at the same moment cannot be assigned and a change is never saved without its history note (or the other way round). Then the detail is read again for the response.
- Add note: one insert with `author_id` = the session user's id. It is not a money write, so no transaction is needed. The lead's `updated_at` is not changed by a note.
- No hard deletes, no soft deletes and no sequence numbers in this slice.

## Authorization behavior

- `GET /admin/leads`, `GET /admin/leads/:id`: `@RequirePermission('leads:read')` → `super_admin`, `sales`, `operations`, `accounts`.
- `PATCH /admin/leads/:id`, `POST /admin/leads/:id/notes`: `@RequirePermission('leads:update')` → `super_admin`, `sales`. `operations` and `accounts` get `403` (they read leads only, section 7).
- `customer`: `403` on all four. Signed out: `401` on all four. A deactivated session gets `401 Your account is deactivated` (from M2-02).
- All staff readers see the full lead, including phone and email, because handling the enquiry needs them (section 7 gives them read access).
- The acting user (`assignee=me`, note author, log lines) comes from `@CurrentUser()`, never from the body or query.
- The route audit test from M2-02 fails if any of the four routes loses its permission.

## Error behavior

| Status | Message                                                                                         | When                                                                         |
| ------ | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 400    | standard validation message with field errors                                                   | bad query values, non-UUID `:id`, empty PATCH body, unknown status, bad note |
| 400    | standard validation message, field `assignedToId`: `Choose an active sales or super admin user` | assignee unknown, deactivated or without `leads:update`                      |
| 401    | `Please sign in to continue` / `Your account is deactivated`                                    | no valid session (from M2-02)                                                |
| 403    | `You do not have permission to do this`                                                         | role without the permission                                                  |
| 404    | `Lead not found`                                                                                | unknown or soft-deleted lead id                                              |
| 429    | `Too many requests`                                                                             | default throttle (60 per minute per IP per route)                            |

There is no `409` in this slice: every status may follow every other (see Open questions).

## Observability behavior

- The request log keeps its one line per request with the request id; lead ids in paths are fine to log.
- One `log` line per write, ids and enum values only:
  - `Lead updated leadId=<uuid> status=<old>-><new> assignedTo=<old|none>-><new|none> by=<uuid>` (only the changed parts are shown)
  - `Lead note added leadId=<uuid> noteId=<uuid> by=<uuid>`
- Never logged: lead name, phone, email, city, the visitor's message or note text (section 16.8: no personal data in logs).
- No audit log table entry yet (M7 adds `audit-log` entries for these events).

## Migration notes

- Name: `m2_04_lead_statuses_and_indexes` (replaces the indexes-only `m2_04_leads_inbox_indexes` approved first; decision 4).
- **Part 1, new status list.** The `lead_status` enum is replaced with `new`, `in_discussion`, `quoted`, `postponed`, `confirmed`, `no_response`, `not_interested`, `cancelled`, `invalid`. PostgreSQL cannot remove enum values in place, so the migration creates the new type, converts every row with the mapping below, switches the `lead.status` column (default stays `new`) and drops the old type. It runs as one migration, so it either fully applies or changes nothing.

  | Old value     | New value        |
  | ------------- | ---------------- |
  | `new`         | `new`            |
  | `contacted`   | `in_discussion`  |
  | `negotiating` | `in_discussion`  |
  | `quoted`      | `quoted`         |
  | `won`         | `confirmed`      |
  | `lost`        | `not_interested` |

  Impact: no row is deleted and every lead keeps a status, but `contacted` and `negotiating` merge into one value, so that difference is lost (owner accepted, decision 5). Production has only website leads, all `new` unless someone changed them in the database, so in practice nothing moves. The conversion SQL is written by hand inside the generated migration file and checked on the local database before it is committed.

- **Part 2, indexes** (additive): `lead (status)` (status filter; the existing `(phone, status)` index only helps when the phone is known), `lead (created_at)` (the list sort and the received-date filter), `lead (assigned_to_id)` and `lead (user_id)` (foreign keys without an index today), and `lead_note (author_id)` (foreign key without an index). The tables are small, so the indexes build in moments.
- An index is a lookup table the database keeps next to a table so filtering and sorting do not read every row. Section 16.6 asks for one on every foreign key and every filter or sort column.

## Assumptions

- The inbox lists every lead whatever its `source`; today all leads are `website` leads, and `source=website` narrows to them once M4 adds manual leads.
- Status changes are free in both directions (a lead can go from `confirmed` back to `in_discussion`), because staff need to correct mistakes and M4 adds the only automatic move (`new`/`in_discussion` to `quoted`).
- History notes are ordinary `lead_note` rows written by the API, with the acting staff member as author, so the notes list answers who did what and when. They are not editable or deletable, like every note in this slice. M4-01's activity timeline can build on them.
- An assignee must be an active user who can update leads (today `sales` or `super_admin`); the check uses `hasPermission(role, 'leads:update')`, so it follows the matrix if it changes.
- Leads stay assigned to a user who is later deactivated; the detail still shows the name. Reassigning is the staff's job.
- `pageSize` max 50 and default 20, the same as the staff and public lists.
- The travel date filter looks at the travel start date only ("leads planning to leave between these days"), because many leads have no end date.
- One list endpoint with many filters serves every inbox tab: an "Open" tab is just several `status` values in one request, so no special `open` value is needed.

## Decisions (November 12th, 2026)

1. **Status and assignee changes are recorded as history notes** (who did what and when), in the same transaction as the change (owner).
2. **One list endpoint with many filters** (owner): status (one or more), source, request type, assignee, search, the lead's city, destination, received dates and travel dates (AC-2, AC-3, AC-11).
3. **Only active `sales` and `super_admin` users can be assigned a lead** (the users who can update leads) (owner).
4. **The index migration is approved** (owner). Because the statuses change too (decision 5), it is renamed `m2_04_lead_statuses_and_indexes`; its full impact is in Migration notes.
5. **New lead statuses** (owner): `new` (just arrived), `in_discussion` (talking with the customer), `quoted` (quote sent) and `postponed` (will travel later) are open; `confirmed` (customer said yes), `no_response` (stopped replying), `not_interested` (said no), `cancelled` (confirmed, then cancelled) and `invalid` (spam, wrong number, test or repeat lead) are finished. Old values map as in Migration notes. The website duplicate check treats the four open values as open (AC-12, owner OK to change `src/public/leads/`). Any status may move to any other. Since M2-08 (November 14th, 2026), a lead past `new` must have an assignee; see `docs/specs/M2/M2-08-lead-assignee-required.spec.md`.

## Open questions

None. All questions from the first draft are answered under Decisions.

## Test evidence

Plan (results are added after implementation):

| AC    | Level      | File                                   | Test name                                                                                                                                                         |
| ----- | ---------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-1  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-1 lists leads newest first, paginated, without soft-deleted rows`                                                                                             |
| AC-2  | Unit       | `src/leads/leads.logic.spec.ts`        | `resolveAssigneeFilter maps me, none and a UUID` (table-driven)                                                                                                   |
| AC-2  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-2 filters by one or several statuses, source, requestType and assignee`; `AC-2 400 for unknown filter values`                                                 |
| AC-3  | Unit       | `src/leads/leads.logic.spec.ts`        | `phoneSearchDigits strips spaces, plus and leading zeros; null below 4 digits` (table-driven)                                                                     |
| AC-3  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-3 q matches name, email and phone digits`                                                                                                                     |
| AC-4  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-4 detail returns every field, items with names, account, assignee and notes oldest first`                                                                     |
| AC-5  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-5 404 for unknown and soft-deleted leads on all three id routes; 400 for a non-UUID id`                                                                       |
| AC-6  | Unit       | `src/leads/leads.logic.spec.ts`        | `historyNoteTexts writes status, assign, reassign and unassign texts; none when nothing changed`; `statusLabel covers all nine statuses` (table-driven)           |
| AC-6  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-6 status changes in any direction, adds a history note and returns the detail`; `AC-6 same status adds no note`; `AC-6 400 for empty body and unknown status` |
| AC-7  | Unit       | `src/leads/leads.logic.spec.ts`        | `checkAssignee accepts active sales and super admin; refuses customer, operations, accounts and inactive users`                                                   |
| AC-7  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-7 assign, reassign and unassign add history notes; ineligible users change nothing and add no note`                                                           |
| AC-8  | Unit       | `src/leads/leads.logic.spec.ts`        | `normalizeNoteText trims and rejects empty text`                                                                                                                  |
| AC-8  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-8 note is saved with the session user as author and shows last in the detail`; `AC-8 400 for empty or long text`                                              |
| AC-9  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-9 each role is allowed or forbidden on the four routes as the matrix says` (4 routes x 5 roles)                                                               |
| AC-9  | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-9 signed out gets 401 on all four routes`                                                                                                                     |
| AC-10 | Unit       | `src/leads/leads.logic.spec.ts`        | `describeLeadChange lists only the changed status and assignee`                                                                                                   |
| AC-10 | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-10 write log lines carry ids only, never name, phone, email or note text`                                                                                     |
| AC-11 | Unit       | `src/leads/leads.logic.spec.ts`        | `pakistanDayRange turns YYYY-MM-DD into UTC start and end`; `checkDateRange refuses from after to`                                                                |
| AC-11 | HTTP (e2e) | `test/leads-admin.e2e-spec.ts`         | `AC-11 city, destination, created and travel date filters`; `AC-11 400 for bad dates and from after to`                                                           |
| AC-12 | HTTP (e2e) | `test/public-lead-capture.e2e-spec.ts` | `AC-12 open statuses block a duplicate quote request` and `AC-12 finished statuses let a duplicate quote request through` (table-driven over all nine)            |

Leads, items and notes are created with the test Prisma client. Users for each role come from `signInAs(app, role)`; each role signs in once per file (`beforeAll`) because Better Auth hashes every test password and a sign-up per test would make the file very slow (see the M2-02 note in `docs/PROGRESS.md`).

AC-12 is split in two tests on purpose: the public quote endpoint allows five
submissions per IP per hour, so nine table rows in one test would hit the
throttler and fail with `429`.

### Results

1. RED (unit, before `leads.logic.ts` existed):
   `src/leads/leads.logic.spec.ts` failed with
   `Error: Cannot find module './leads.logic.js' imported from .../leads.logic.spec.ts`
   (`Test Files 1 failed`, `Tests no tests`).
2. RED (HTTP, before the controller existed): all 18 tests in
   `test/leads-admin.e2e-spec.ts` failed with
   `expected 200 "OK", got 404 "Not Found"` / `expected 201 "Created", got 404`.
3. GREEN (unit): `npx vitest run src/leads/leads.logic.spec.ts` →
   `Test Files 1 passed (1)`, `Tests 10 passed (10)`.
4. GREEN (HTTP): `npx vitest run --config ./vitest.config.e2e.ts test/leads-admin.e2e-spec.ts`
   → `Test Files 1 passed (1)`, `Tests 18 passed (18)`.
5. Regression guard for the status list:
   `npx vitest run --config ./vitest.config.e2e.ts test/public-lead-capture.e2e-spec.ts`
   → `Tests 33 passed (33)` after the `won` → `confirmed` rewrite and the two
   AC-12 tests.
6. Whole suite: `npm run test:unit` → 24 files, 500 passing;
   `npm run test:e2e` → 15 files, 160 passing (see the final gate below).
7. Gates: `npm run lint`, `npm run format:check`, `npm run typecheck` and
   `npm run ci:local` are clean.
