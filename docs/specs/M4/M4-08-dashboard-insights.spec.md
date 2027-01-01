# M4-08 Dashboard insights

Status: implemented
Repo: api
Related spec: API `M2-07-admin-dashboard-counts`, `M2-10-admin-role-and-lead-visibility`; web `M4-08-dashboard-insights`
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Notes: `docs/specs/M4/m4-08-dashboard-insights.notes.md` (owner Q&A)

## Goal

One endpoint gives `/admin` its insights for a chosen period: per staff member and team lead numbers, with month, trip, source and city breakdowns. The API counts; the web only shows (decision 36).

## Non-goals

- No revenue, payments or profit (M6 reports). No trip runs.
- No charts or lists of leads: a click in the web opens `GET /admin/leads` with filters.
- No cache, no stored totals, no change to `GET /admin/dashboard`.

## Acceptance criteria

AC-1 Period
Given `from=2026-11-01&to=2026-11-30`
When a staff member calls the route
Then only leads received on those Pakistan days count (the same rule as the leads list `createdFrom` / `createdTo`). Without dates the period is the current Pakistan month.

AC-2 Lead numbers
Given leads in the period
When they are counted
Then `handled` is every lead, `confirmed` those with status `confirmed`, and `successRate` is `confirmed` out of `handled` as a whole percent, rounded (`null` when `handled` is 0; Q1).

AC-3 Quotation numbers
Given those leads have quotations
When they are counted
Then `quotationsSent` counts their quotations ever sent and `quotationsAccepted` those accepted; drafts and archived quotations never count.

AC-4 Left out
Given soft-deleted leads and leads with status `invalid`
When anything is counted
Then they are left out of every number.

AC-5 Per person and team
Given an `admin` or `super_admin`
When they call the route
Then `people` has one row per assignee with leads in the period, plus every active `sales` / `admin` / `super_admin` with zeros, and `team` is the total including unassigned leads.

AC-6 Sales see only their own
Given a `sales` member
When they call the route
Then `people` has only them, and `team` and every breakdown count only the leads assigned to them.

AC-7 Breakdowns
Given leads in the period
When they are counted
Then `byMonth` lists every month in the period (zeros too), `bySource` every source, and `byTrip` and `byCity` the top 10 by `handled` plus one `other` row.

AC-8 Highlights
Given the breakdowns
When the answer is built
Then `highlights` names the best month, top trip, top source (by `confirmed`) and, for admins only, the person with the most confirmed leads; a tie goes to the earliest month or the first name A to Z.

AC-9 Same numbers as the list
Given any number in the answer
When the web opens the leads list with the matching filters (period, assignee, source, city)
Then the list total equals that number.

## Affected modules

- `src/dashboard/`: new insights route, service and DTOs; pure `insights*.logic.ts` files for the period, rates, groups, top 10 and highlights.
- `test/route-permissions.e2e-spec.ts`: the new route joins the audit list.
- Reads `lead`, `quotation`, `user`. Reuses the lead scope and Pakistan-day helpers from `src/leads/`. No migration, no new dependency.

## API contract

| Method and path (operation)                                          | Request                           | Responses                           |
| -------------------------------------------------------------------- | --------------------------------- | ----------------------------------- |
| `GET /api/v1/admin/dashboard/insights` (`getAdminDashboardInsights`) | query `from`, `to` (`YYYY-MM-DD`) | `200` insights, `400`, `401`, `403` |

- Answer: `{ period: { from, to }, team, people[], byMonth[], byTrip[], bySource[], byCity[], highlights }`.
- Every row has `handled`, `confirmed`, `successRate`. `team` and `people` rows add `quotationsSent`, `quotationsAccepted`.
- A `people` row adds `userId`, `name`, `image`; a `byMonth` row `month` (`2026-11`); `byTrip` `tripId`, `title` (`null` for leads with no trip); `bySource` `source`; `byCity` `city` (`null` when empty).

## Data and transaction behavior

Read only, no transaction. Counts are live on every call. Cities group after trimming, any case (`lahore ` and `Lahore` are one row, shown as the most common spelling).

## Authorization behavior

| Role                     | Insights                               |
| ------------------------ | -------------------------------------- |
| `super_admin`, `admin`   | every lead, every person, team total   |
| `sales`                  | only the leads assigned to them (AC-6) |
| `operations`, `accounts` | `403` (no lead access, decision 32)    |
| `customer` / guest       | `403` / `401`                          |

Uses the existing `leads:read` and `leads:read:all` keys; `src/auth/permissions.ts` does not change.

## Error behavior

| Case                                       | Status | Message                               |
| ------------------------------------------ | ------ | ------------------------------------- |
| `from` or `to` not a real `YYYY-MM-DD` day | `400`  | the standard validation message       |
| Only one of `from` / `to` sent             | `400`  | `Send both from and to, or neither`   |
| `from` after `to`                          | `400`  | `from must be on or before to`        |
| Period longer than 24 months               | `400`  | `The period can be at most 24 months` |

## Observability behavior

Each call logs the actor id, role and period at `log` level. No names, phones or counts per person are logged.

## Assumptions

- A lead counts for its current assignee; reassigning it moves it, with its quotations, to the new person.
- The trip breakdown uses the lead's linked trip. The leads list has no trip filter yet, so AC-9 skips trips (API `M4-14-quote-decided-date-and-lead-filters`, drafted December 9th, 2026, adds trip and exact city filters).
- Quotations follow their lead's received date (one date rule for everything, Q2).

## Decisions (owner, December 3rd, 2026)

- Q1 A: success rate is confirmed out of all handled (AC-2).
- Q2 A: a lead (and its quotations) falls in the month it was received; no migration (AC-1, AC-9).
- Q3 A: with no dates the period is the current Pakistan month (AC-1).

## Implementation notes

- Errors use the standard shape: `400` `Validation failed` with `errors: [{ field, message }]` holding the Error behavior messages.
- The `other` row of `byTrip` / `byCity` appears only past 10 groups and is marked `isOther: true`; ties in `byTrip` / `byCity` go A to Z, empty last.
- Highlights are `null` when nothing in the period is confirmed. For AC-9 the web adds `status=invalid&statusMode=exclude` to the list link; the list's city filter is "contains".

## Test evidence

| AC    | Level | File                                          | Test name                                              |
| ----- | ----- | --------------------------------------------- | ------------------------------------------------------ |
| AC-1  | unit  | `src/dashboard/insights-period.logic.spec.ts` | `current Pakistan month; keeps the dates sent`         |
| AC-1  | e2e   | `test/admin-dashboard-insights.e2e-spec.ts`   | `counts leads received on the Pakistan days`           |
| AC-2  | unit  | `src/dashboard/insights.logic.spec.ts`        | `confirmed out of handled, rounded; null when empty`   |
| AC-3  | e2e   | `test/admin-dashboard-insights.e2e-spec.ts`   | `lead and quotation numbers; drafts, archived ignored` |
| AC-4  | e2e   | `test/admin-dashboard-insights.e2e-spec.ts`   | `deleted and invalid leads left out`                   |
| AC-5  | e2e   | `test/admin-dashboard-insights.e2e-spec.ts`   | `admins see every person and the team`                 |
| AC-6  | e2e   | `test/admin-dashboard-insights.e2e-spec.ts`   | `sales see only the leads assigned to them`            |
| AC-7  | unit  | `src/dashboard/insights.logic.spec.ts`        | `byMonth, bySource, byTrip top 10 + other, byCity`     |
| AC-8  | unit  | `src/dashboard/insights.logic.spec.ts`        | `highlights; ties; none without confirmed`             |
| AC-9  | e2e   | `test/admin-dashboard-insights.e2e-spec.ts`   | `numbers equal the filtered leads list total`          |
| roles | e2e   | `test/admin-dashboard-insights.e2e-spec.ts`   | `allowed / 403 / 401; bad period 400`                  |

- Red (December 3rd, 2026): unit, 2 files fail to load (`insights.logic.js` missing); HTTP, 11 of 11 fail with `404` (no route).
- Green: unit 885 of 885 (58 files); HTTP: insights, dashboard, route permissions, Swagger and leads filters files all pass (the full HTTP suite is left to CI, as M4-07). Lint, format check, typecheck and `openapi:export` clean.
