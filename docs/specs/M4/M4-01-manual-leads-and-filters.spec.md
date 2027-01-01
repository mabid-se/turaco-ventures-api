# M4-01 Manual leads, detail edits and archive

Status: implemented
Repo: api
Related spec: API `M1-04-quote-request-and-contact` (field rules reused), `M2-10-admin-role-and-lead-visibility` and `M2-13-leads-inbox-support` (scope, numbers, filters); web M4 "Add lead" form (waits for this slice)
Drafted: November 29th, 2026
Approved: November 29th, 2026 (owner)
Implemented: November 30th, 2026
Notes: `docs/specs/M4/m4-01-manual-leads-and-filters.notes.md` (owner Q&A)
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Staff add a lead by hand for enquiries by call, WhatsApp, walk-in, Facebook or Instagram, fix its details later, and archive a lead entered by mistake (Q5 B).

## Non-goals

- Filters, sorting and search: built in M2-13; no list change (the slug keeps its old name).
- No restore of an archived lead, and no archive list.
- No quotation, no customer account link (M5), no message to the customer; no Turnstile or honeypot.

## Acceptance criteria

AC-1 Sales adds a lead from a call
Given a signed-in `sales` user
When they `POST` `name`, `countryCode` + `phoneNumber`, `source: "call"` and `requestType: "trip"`
Then `201` returns the lead in the `GET /admin/leads/:id` shape: status `new`, the next lead number, assigned to themselves.

AC-2 Admin or super admin chooses the assignee
Given a `super_admin` or `admin`
When they send `assignedToId` of an active `sales`, `admin` or `super_admin` user, or leave it out
Then the lead is assigned to that person, or starts unassigned.

AC-3 Assignee rules
Given a new lead
When `sales` sends any `assignedToId` (even their own), or an admin sends a deactivated, non-staff or unknown user
Then `403` for sales, `400` on `assignedToId` for the admin, as `PATCH` today; nothing is saved.

AC-4 Four things are required (Q1 B)
Given a call where staff know only a name and a phone
When they send name, phone, `source` and `requestType` (`trip`, `hotel`, `transport` or `general`)
Then it is saved with the website defaults: `adults` 1, `children` 0, `preferredContact` `whatsapp`.

AC-5 Optional details are saved (Q2 B)
Given staff also send any website quote field (email, city, trip, departure, destination, dates, people, category, hotels, vehicles, notes)
When the lead is saved
Then each is stored as on a website lead. Any trip, destination, hotel, room type or vehicle not archived may be chosen, published or not.

AC-6 Wrong details are refused
Given an unknown or archived reference, a departure of another trip, a room type of another hotel, a past start date, an end before the start, rooms or vehicles on the wrong request type, or a bad phone
When the lead is sent
Then `400` naming the field, with the website messages (M1-04); nothing is saved.

AC-7 Source is a staff channel (Q3 A)
Given a manual lead
When `source` is `whatsapp`, `call`, `walk_in`, `facebook` or `instagram`
Then it is saved; `website`, a missing value or any other word is `400` on `source`.

AC-8 Repeats (Q4 A)
Given the phone already has an open lead, or the form sends the same optional `submissionKey` (a UUID) twice
When the lead is sent
Then the first case saves a new lead anyway (no `409`); the second answers `201` with the first lead, so a double click makes one lead.

AC-9 History notes on a new lead
Given any manual lead
When it is saved
Then it has a `history` note by the creator, `Lead added by Sara Khan from Call`, then `Assigned to Bilal Ahmed` when it has an assignee.

AC-10 Staff fix a lead's details
Given a lead the caller can see (website or manual)
When they `PATCH /admin/leads/:id` with any field from AC-4 and AC-5
Then only the sent fields change; `null` clears an optional one; sending `hotels` or `vehicles` replaces that list. The lead after the change must pass AC-6 (a past start date only when dates are sent). `source` stays `website` on website leads and never becomes `website`.

AC-11 Detail edits leave a trace
Given an edit that changes something
When it is saved
Then one `history` note by the editor names the changed fields, `Details changed: name, phone, travel dates` (no values). Same values as before: no note. Status and assignee keep their M2 notes.

AC-12 Archive a lead
Given a lead the caller can see
When they `DELETE /admin/leads/:id`
Then `200` returns it with `archivedAt` set. It leaves the inbox, detail (`404`), dashboard count and duplicate check; it keeps its number, which is never reused.

## Affected modules

- `src/leads/`: create and archive routes, wider `PATCH` body, the shared detail rules, history notes, `archivedAt` on the detail.
- `src/public/leads/`: field rules and reference checks reused by staff routes.
- `openapi.json`: exported again. No change to `src/auth/permissions.ts`.

## API contract

| Method and path                  | Request                                                                                               | Responses                                       |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| POST `/api/v1/admin/leads`       | `createLead`: website quote fields (no Turnstile), `source`, optional `assignedToId`, `submissionKey` | 201 `LeadDetailResponseDto`; 400, 401, 403      |
| PATCH `/api/v1/admin/leads/:id`  | `updateLead`: today's `status`, `assignedToId`, plus the detail fields (AC-10)                        | 200 `LeadDetailResponseDto`; 400, 401, 403, 404 |
| DELETE `/api/v1/admin/leads/:id` | `archiveLead`: none                                                                                   | 200 `LeadDetailResponseDto`; 400, 401, 403, 404 |

The detail gains `archivedAt` (`null` unless archived). An empty `PATCH` body stays `400`.

## Data and transaction behavior

- No migration: every field exists on `lead`, `lead_item` and `lead_note`; archive sets `lead.deleted_at`.
- Create is one transaction: number, lead, items and notes; a failure saves nothing and raises no counter.
- An edit is one transaction: the change, the replaced items and its notes.
- Received time is the moment of saving; `userId` stays empty (M5 links accounts).

## Authorization behavior

| Role                           | Create                      | Edit details         | Archive              |
| ------------------------------ | --------------------------- | -------------------- | -------------------- |
| super_admin, admin             | yes, may assign             | every lead           | every lead           |
| sales                          | yes, assigned to themselves | own leads (else 404) | own leads (else 404) |
| operations, accounts, customer | 403                         | 403                  | 403                  |

Keys `leads:create`, `leads:update`, `leads:delete` and `leads:assign` exist already; signed out is `401`.

## Error behavior

| Case                                   | Status | Message                                                          |
| -------------------------------------- | ------ | ---------------------------------------------------------------- |
| Missing or wrong field (AC-4 to AC-10) | 400    | `Validation failed`, `errors` names the field                    |
| Ineligible assignee (AC-3)             | 400    | `Choose an active sales, admin or super admin user`              |
| Sales sends `assignedToId` (AC-3)      | 403    | `You do not have permission to change who a lead is assigned to` |
| Lead missing, archived or not theirs   | 404    | `Lead not found`                                                 |

## Observability behavior

- Info lines with ids and field names only, never a name, phone, email or note: `Lead created leadId=<id> leadNumber=TV 2611.59 source=call by=<userId>`, `Lead updated leadId=<id> fields=name,phone by=<userId>`, `Lead archived leadId=<id> by=<userId>`.

## Assumptions

- A staff-chosen hotel needs no room type or rooms, as on a website trip request.
- Quotations do not exist yet; M4-03 decides what archiving a lead with quotations does.

## Decisions (owner, November 29th, 2026)

- Q1 B: only name, phone, source and request type are required; the rest is checked when given (AC-4).
- Q2 B: staff may choose any item that is not archived, published or not (AC-5).
- Q3 A: `website` is never a staff-chosen source (AC-7).
- Q4 A: an open lead with the same phone does not block a new one (AC-8).
- Q5 B: detail edits and archive are part of this slice (AC-10 to AC-12).

## Implementation notes

- `PATCH /admin/leads/:id` moved to a new `LeadUpdatesService` (with archive); `LeadsService` keeps reads and notes, and `ManualLeadsService` creates.
- The website's reference check takes a `publishedOnly` option; the public forms keep the default (published only).
- An edit looks up only the references it sends, so a lead whose trip was archived later can still have its name fixed.
- Notes and items written together are one millisecond apart, so the timeline keeps their order.
- An empty `PATCH` body now says `Send at least one field to change` (field `status`, as before).

## Test evidence

Red (before the code):

- Unit `manual-lead.logic.spec.ts`, `lead-details.logic.spec.ts` (stubs): `Tests 18 failed (18)`, assertion failures such as `expected [ 'stub' ] to deeply equal []`.
- e2e `leads-create`, `leads-edit`, `route-permissions`: `Tests 15 failed (15)`: `expected 201 "Created", got 404` (no route), `expected 200, got 400` (details stripped from `PATCH`), the route list one short.

Green (after the code):

- Unit: 50 files, 797 tests passing.
- e2e, the 3 files above: `Tests 15 passed (15)`. Full run: 393 of 396. Two `leads-admin` tests list every detail key and now include `archivedAt` (AC-12); the third (AC-7) timed out on the slow test database (76-minute run). Rerun of `leads-admin.e2e-spec.ts`: `Tests 25 passed (25)`.
- `npm run lint`, `format:check`, `typecheck` clean; `openapi:export` adds `createLead`, `archiveLead`, `CreateLeadDto` and the new `UpdateLeadDto` and detail fields; a second export changes nothing.

Plan:

| AC          | Level | File                                  | Test name                                                       |
| ----------- | ----- | ------------------------------------- | --------------------------------------------------------------- |
| AC-1, AC-2  | e2e   | `test/leads-create.e2e-spec.ts`       | `AC-1/2 sales self-assigned; admins assign or leave unassigned` |
| AC-3        | e2e   | `test/leads-create.e2e-spec.ts`       | `AC-3 sales assignee is 403; ineligible assignee is 400`        |
| AC-4, AC-5  | e2e   | `test/leads-create.e2e-spec.ts`       | `AC-4/5 four fields are enough; details and items are saved`    |
| AC-6        | unit  | `src/leads/manual-lead.logic.spec.ts` | `checks dates and request-type combinations`                    |
| AC-6, AC-7  | e2e   | `test/leads-create.e2e-spec.ts`       | `AC-6/7 bad references, details and sources are 400`            |
| AC-8        | e2e   | `test/leads-create.e2e-spec.ts`       | `AC-8 same phone saves; repeated submissionKey returns first`   |
| AC-9, AC-11 | unit  | `src/leads/manual-lead.logic.spec.ts` | `creation and details-changed note texts`                       |
| AC-9        | e2e   | `test/leads-create.e2e-spec.ts`       | `AC-9 history notes on a new lead`                              |
| AC-10       | e2e   | `test/leads-edit.e2e-spec.ts`         | `AC-10 sent fields change, null clears, lists replaced`         |
| AC-11       | e2e   | `test/leads-edit.e2e-spec.ts`         | `AC-11 one details note per real change`                        |
| AC-12       | e2e   | `test/leads-edit.e2e-spec.ts`         | `AC-12 archived lead leaves inbox, detail, count and check`     |
| Roles       | e2e   | both files                            | `each role allowed or forbidden; route audit lists the routes`  |
