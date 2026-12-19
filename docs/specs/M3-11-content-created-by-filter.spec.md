# M3-11 "Added by" on content and its list filter

Status: implemented
Repo: api
Related spec: API `M3-02` to `M3-05` (the four content modules), `M3-09-vendor-code-and-list-filters` (the filter
style); web admin destinations, hotels, transport and trips panels (wait for this)
Approved: December 19th, 2026. Drafted: December 18th, 2026. The owner asked for an "uploaded by" filter on the admin destinations list, then chose
all four content lists (Q1 B).
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Each destination, hotel, vehicle and trip remembers the staff member who added it. The four admin lists show that
person and can be filtered by them.

## Non-goals

- Who last edited an item: not recorded here.
- Room types, rates, itinerary days and photos: they belong to their item and get no creator of their own.
- Public routes: unchanged; they never show staff names.

## Acceptance criteria

- AC-1 Given a staff member who may create content, when they add a destination, hotel, vehicle or trip, then it
  records them as its creator. The client cannot set or change the creator.
- AC-2 Given an admin list or one admin item of these four kinds, then each has `createdBy` with the person's id and
  name, or `null` for items added before this change (Q2 A).
- AC-3 Given `createdBy=<id>` (repeatable) on an admin list, then only items added by any of those people show.
  `createdByMode=exclude` shows the others, as the M3-09 filters do.
- AC-4 Given `createdBy=unknown`, then items with no recorded creator match (alone or with ids).
- AC-5 Given `GET /admin/<kind>/creators`, then it lists each person who added at least one item of that kind (id and
  name, by name), for the web's filter choices. Archived items count too.
- AC-6 Given `createdBy` with a value that is neither a UUID nor `unknown`, then the answer is `400` naming the field.
- AC-7 Given the other filters, `q`, `archived` and paging, then they combine with `createdBy` (all must match).

## Affected modules

- `prisma/schema.prisma` and one migration: `m3_11_content_created_by`.
- `src/destinations/`, `src/hotels/`, `src/vehicles/`, `src/trips/`: create, list query, response DTOs, creators route.
- `src/common/listing/`: the shared `createdBy` filter rule.
- `openapi.json`: exported again.

## API contract

All under `/api/v1`, staff only. `<kind>` is `destinations`, `hotels`, `vehicles` or `trips`.

| Method and path              | Request                                                | Responses                                 |
| ---------------------------- | ------------------------------------------------------ | ----------------------------------------- |
| `POST /admin/<kind>`         | unchanged                                              | `201` with `createdBy` (AC-1, AC-2)       |
| `GET /admin/<kind>`          | new `createdBy[]` (UUID or `unknown`), `createdByMode` | `200` rows with `createdBy`; `400` (AC-6) |
| `GET /admin/<kind>/{id}`     | unchanged                                              | `200` with `createdBy`                    |
| `GET /admin/<kind>/creators` | none                                                   | `200` `{ data: [{ id, name }] }`          |

`createdBy` is `{ id, name } | null`.

## Data and transaction behavior

- Migration `m3_11_content_created_by`: adds an optional `created_by_id` column (a link to the user) and an index to
  the four tables. Existing items keep every value; their creator stays empty (Q2 A). Nothing is removed.
- A user is never deleted (staff are deactivated), so the link is kept; a deactivated creator still shows by name.

## Authorization behavior

- Reading `createdBy` and the creators routes: every role that may read content today (`content:read`).
- Creating: unchanged (`content:create`). Each role gets an allowed or forbidden test on the new routes.

## Error behavior

- `400` for a bad `createdBy` or mode (AC-6), with the usual error shape. `401` and `403` as on the other admin routes.

## Observability behavior

Not applicable: no new logs or events; names are not written to logs.

## Decisions

- Q1 B: all four content lists in this slice (owner, December 18th, 2026).
- Q2 A: items added before this change show no creator ("Unknown" in the admin); we do not guess.

## Test evidence

| AC               | Level | File                                          | Test                                                         |
| ---------------- | ----- | --------------------------------------------- | ------------------------------------------------------------ |
| AC-3, AC-4       | unit  | `src/common/listing/created-by.logic.spec.ts` | include, exclude, `unknown`, alone and with ids              |
| AC-1, AC-2       | HTTP  | `test/content-created-by.e2e-spec.ts`         | create records the caller; detail and rows show it or `null` |
| AC-3, AC-4, AC-7 | HTTP  | `test/content-created-by.e2e-spec.ts`         | filters by people and `unknown`; with `q`, archived, paging  |
| AC-5             | HTTP  | `test/content-created-by.e2e-spec.ts`         | people once, by name; every staff role allowed, others not   |
| AC-6             | HTTP  | `test/content-created-by.e2e-spec.ts`         | bad value or mode gives `400` naming the field               |

The HTTP file runs each case for all four kinds. The four older admin e2e files now expect `createdBy` in every
answer, and the route audit lists the four `creators` routes.

Red (December 19th, 2026): unit 5 failed (`created-by.logic.ts` missing). HTTP: 24 of 24 failed (no `createdBy` in the
answers, no `created_by_id` column, `/creators` read as an id and answered `400`, a bad `createdBy` accepted).

Green (December 19th, 2026): unit 5 of 5 and HTTP 24 of 24 passing. Full local run: unit 1,281 and HTTP 825 passing;
lint, format and typecheck clean; `openapi.json` exported.
