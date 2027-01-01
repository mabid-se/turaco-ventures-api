# M2-10 admin role and lead visibility notes

Date: November 18th, 2026
Spec: `docs/specs/M2/M2-10-admin-role-and-lead-visibility.spec.md`
Depends on: `docs/specs/M2/M2-09-admin-role-requirements-alignment.spec.md` (decision 32 and the section 7 matrix, owner decisions of November 16th, 2026)
Web counterparts: web `M2-03` (guards and menus), web `M2-08` mockup round 3, web `M2-05` (leads inbox). All three wait for this slice's `openapi.json`.

## Q&A decisions (owner confirmed)

1. **Q: What does the dashboard's "new leads" number show for operations and accounts?**
   - **A: `0`.**
   - **Why:** after this slice, operations and accounts cannot open any lead. A number like "12 new leads" would point them to something they cannot use. The web hides that tile for them anyway, and `0` is a safe value if it ever shows. The response shape does not change, so the web's generated client does not change either.
   - **Example:**

     | Who calls `GET /admin/dashboard` | `newLeads`                               |
     | -------------------------------- | ---------------------------------------- |
     | Super admin, admin               | every `new` lead (for example 12)        |
     | Sales user Ayesha                | only the `new` leads assigned to her (3) |
     | Operations, accounts             | `0`                                      |

2. **Q: Can a sales user send their own id as `assignedToId`, since that changes nothing?**
   - **A: No. Any `assignedToId` field from sales answers `403`, even their own id and even `null`.**
   - **Why:** the rule is one sentence: sales never sends that field. The API checks it before reading the database, so the answer also says nothing about whether the lead exists. The web has a clear rule as well: the sales screen sends only `status`. If the web makes a mistake, it shows up right away during development instead of failing later in a rare case. Accepting a "no change" value would mean loading the lead first and comparing, which gives one field three outcomes (allowed, 403, 404) and needs more code and tests for no real gain.
   - **Example:** Ayesha sends `PATCH /admin/leads/<her lead>` with `{ "status": "quoted", "assignedToId": "<her own id>" }` and gets `403 You do not have permission to change who a lead is assigned to`. Nothing is saved. The same request with only `{ "status": "quoted" }` answers `200`.

3. **Q: What happens to the leads of someone who is deactivated, or moved to a role that cannot hold leads?**
   - **A: Their leads are unassigned automatically, in the same request as the staff change. Built in this slice (AC-11).**
   - **Why:** a lead assigned to someone who has left is invisible work: nobody is told to follow it up. Once unassigned, the lead shows under "Unassigned" (`assignee=none`) for admins and the super admin, who give it to someone else. Everything happens in one database transaction. In plain words, the deactivation, the unassigned leads and their history notes are saved together or not at all, so the data is never half-changed.
   - **What counts:** deactivation (`isActive: false`), or a role change to `operations` or `accounts`. A move between `sales` and `admin` unassigns nothing, because both roles can hold leads. Reactivating the person, or changing their role back, does not give the old leads back.
   - **Example:** the super admin deactivates Ayesha. Each of her open leads now has no assignee and a history note `Unassigned from Ayesha Khan (deactivated)`, written in the super admin's name. If she had been moved to operations instead, the note reads `Unassigned from Ayesha Khan (role changed to Operations)`.

4. **Q: Which of their leads are unassigned: all of them, or only open ones?**
   - **A: Only open leads: `new`, `in_discussion`, `quoted`, `postponed`, `no_response`. Closed leads (`confirmed`, `not_interested`, `cancelled`, `invalid`) keep the person who handled them.**
   - **Why:** nobody needs to follow up a closed lead, and keeping the name means later sales reports can still answer "who closed this booking?".
   - **Exception to M2-08:** M2-08 says only a `new` lead may be unassigned. Unassigning a `quoted` lead breaks that on purpose. The lead waits under "Unassigned", and its next status change needs an assignee first (the M2-08 check is unchanged and asks for one).
   - **Example:** Ayesha had five leads: two `new`, one `quoted`, one `confirmed`, one `cancelled`. After she is deactivated, the two `new` leads and the `quoted` lead are unassigned with a note. The `confirmed` and `cancelled` leads still show "Ayesha Khan" as the assignee.

## Implementation guardrails for Prompt B

- Role names live only in `src/auth/permissions.ts`. The leads and dashboard services ask for `leads:read:all` and `leads:assign`; they never compare against `'sales'`.
- The sales scope is added inside the Prisma `where` (list, count, detail, update, note, dashboard), never filtered afterwards, so `meta.total` and `404` stay correct.
- The `assignedToId` refusal (`403`) runs before any lead is read.
- Put the open and closed status lists in `leads.logic.ts` as constants, with unit tests. Put the "does this staff change remove lead eligibility?" check in `staff.logic.ts`, also unit tested.
- Unassign and write the history notes inside the existing `PATCH /admin/staff/:id` transaction (`updateMany` plus `createMany`). A refused staff change (`409`) changes no lead.
- Log ids and counts only (`leadsUnassigned=<count>`), never names, phones or emails.
- State the migration `m2_10_admin_role` and its impact (additive: one new `user_role` value, no data change, cannot be dropped later without recreating the enum) before applying it.
- Run `npm run openapi:export` at the end; `admin` must appear in every role enum.
