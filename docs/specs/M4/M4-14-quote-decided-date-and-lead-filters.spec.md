# M4-14 Quote decided date and lead filters

Status: implemented
Repo: api
Related spec: API `M4-06-share-link-and-public-quote`, `M4-04-quotation-numbering-and-status` (`decidedAt`), `M4-01-manual-leads-and-filters`, `M4-08-dashboard-insights`; web `M4-06-public-quote-page` (Q1 B), `M4-08-dashboard-insights` (Q1 C), built after this slice
Drafted: December 9th, 2026 (owner: "can we do both the date and filter in api alongside?")
Approved: December 9th, 2026 (owner, in chat: "approved run prompt b"). Implemented the same day (Prompt B, before web M4-06 and M4-08).
Notes: `docs/specs/M4/m4-14-quote-decided-date-and-lead-filters.notes.md`
Tests: first (unit and HTTP e2e), see Test evidence

## Goal

The public quote says on which day the quotation was accepted or declined. The leads list can filter by trip and by exact city, so every bar on the web's dashboard insights opens exactly the leads it counts.

## Non-goals

- No migration: `quotation.decided_at` exists since M4-04 and `lead.trip_id` since M1.
- No change to the insights numbers, the existing `city` filter ("contains") or any other list filter.
- No date for a sent, draft or expired quote beyond what the public quote already sends.

## Acceptance criteria

AC-1 Decided day on the public quote
Given an accepted or rejected quotation with a link
When `GET /public/quotes/:token` is called
Then the answer has `decidedOn`, the Pakistan day of `decidedAt` (`2026-11-17`).

AC-2 No decided day
Given a draft, sent or expired quotation, or an old accepted one with no `decidedAt`
When its public quote is read
Then `decidedOn` is `null`.

AC-3 Trip filter
Given leads for several trips and some with no trip
When `GET /admin/leads?trip=<id>&trip=none` is called
Then only leads for that trip and leads with no trip come back. `trip` takes trip ids and `none`.

AC-4 Exclude trips
Given the same leads
When `tripMode=exclude` is sent with `trip=<id1>&trip=<id2>`
Then leads for those trips are left out and leads with no trip stay; adding `none` leaves them out too (as `assignee`).

AC-5 Exact city filter
Given leads from "Lahore", " lahore " and "Lahore Cantt"
When `cityIs=Lahore` is called
Then the first two come back and "Lahore Cantt" does not (trimmed, any case). `cityIs` takes several cities and `none` (no city).

AC-6 Exclude cities
Given the same leads
When `cityIsMode=exclude` is sent with `cityIs=Lahore&cityIs=Karachi`
Then those cities are left out and leads with no city stay; adding `none` leaves them out too.

AC-7 Same numbers as insights
Given any insights row for a trip, a city, "No trip chosen", or the `other` trip or city row
When the leads list is called with the period, `status=invalid&statusMode=exclude` and the matching `trip` or `cityIs` values (an `other` row: its top 10 with `exclude`, plus `none` when the no-trip or no-city row is among them)
Then the list total equals the row's `handled`.

AC-8 Bad values
Given `trip=abc` (not a UUID or `none`), or a `cityIs` value longer than 100 characters
When the list is called
Then the answer is `400` with the standard validation message.

## Affected modules

- `src/quotations/`: public quote logic, select and DTO gain `decidedOn`.
- `src/leads/`: `list-leads-query.dto.ts` and `lead-filters.ts` gain `trip`, `tripMode`, `cityIs`, `cityIsMode`.
- `openapi.json` exported. No migration, no new dependency.

## API contract

| Method and path (operation)                           | Change                                                    | Responses                     |
| ----------------------------------------------------- | --------------------------------------------------------- | ----------------------------- |
| `GET /api/v1/public/quotes/:token` (`getPublicQuote`) | answer adds `decidedOn` (`YYYY-MM-DD` or `null`)          | as today                      |
| `GET /api/v1/admin/leads` (`listLeads`)               | query adds `trip[]`, `tripMode`, `cityIs[]`, `cityIsMode` | as today; `400` on bad values |

## Data and transaction behavior

Read only. `decidedOn` uses the same Pakistan-day rule as `issuedOn`. Exact city matches the insights grouping (trimmed, any case); an empty city counts as `none`.

## Authorization behavior

Unchanged. The public quote stays open to anyone with the link. The list keeps its scope: sales see only their leads, operations and accounts get `403`.

## Error behavior

| Case                                                  | Status | Message                         |
| ----------------------------------------------------- | ------ | ------------------------------- |
| `trip` not a UUID or `none`                           | `400`  | the standard validation message |
| `cityIs` value over 100 characters                    | `400`  | the standard validation message |
| `tripMode` or `cityIsMode` not `include` or `exclude` | `400`  | the standard validation message |

## Observability behavior

No new logging. Cities, tokens and names are never logged.

## Assumptions

- An unknown trip id is not an error: the list simply comes back empty, as for an unknown assignee.

## Test evidence

| AC         | Level | File                                        | Test                                                  |
| ---------- | ----- | ------------------------------------------- | ----------------------------------------------------- |
| AC-1, AC-2 | Unit  | `src/quotations/public-quote.logic.spec.ts` | `decidedOn for accepted and rejected; null otherwise` |
| AC-1       | HTTP  | `test/public-quotes.e2e-spec.ts`            | `accepted quote shows its decided day`                |
| AC-3, AC-4 | HTTP  | `test/leads-filters.e2e-spec.ts`            | `trip filter: ids, none, exclude`                     |
| AC-5, AC-6 | HTTP  | `test/leads-filters.e2e-spec.ts`            | `exact city: trimmed, any case, none, exclude`        |
| AC-7       | HTTP  | `test/admin-dashboard-insights.e2e-spec.ts` | `trip and city rows equal the filtered list total`    |
| AC-8       | HTTP  | `test/leads-filters.e2e-spec.ts`            | `bad trip or city values answer 400`                  |

Red (December 9th, 2026): the new unit tests failed (no `decidedOn`, no trip or city selection helpers); the new HTTP tests failed with `400` for the unknown `trip`, `tripMode`, `cityIs` and `cityIsMode` parameters and with no `decidedOn` in the public quote.

Green (December 9th, 2026, full local run): unit 1095 of 1095, HTTP 659 of 659. Lint, format check and typecheck clean. `openapi.json` exported (+72 lines: `decidedOn` and the four list parameters); `openapi:check` fails only until that file is committed, because it compares the export with git.

Implementation notes:

- `decidedOn` is also on `GET /me/quotes/:id`, whose answer extends the public quote (covered in `test/me-quotes.e2e-spec.ts`).
- Exact city: the stored spellings come from `lead.groupBy({ by: ['city'] })` and are matched trimmed and in any case in `resolveCitySelection` (`lead-list.logic.ts`); no raw SQL.
- `lead-filters.ts`: one `nullableTerm` builds the assignee, trip and city terms, so `none` and exclude keep leads with no value the same way.
