# M1-10 Remove public startCity

Status: implemented
Approved: December 16th, 2026 (owner in chat: "1 a - approved").
Implemented: December 16th, 2026 (uncommitted, for the owner's review).
Repo: api
Related spec: API `M3-05-trips-crud` (added `departureCities`, kept `startCity` as deprecated), web `M1-08-m1-close-out`
Drafted: December 16th, 2026 (owner: "startCity remove: do it yourself").

## Goal

The public trip responses stop returning the deprecated `startCity` (the first departure city).
`departureCities` stays the only source, so the API keeps one field for one fact.

## Non-goals

- The lead's `startCity` (where the guest starts), sent with a quote request and shown to staff: unchanged.
- Admin trip responses: they already use `departureCities` only.
- Any database change: `startCity` is built from `departure_cities` when a response is made; nothing is stored.

## Acceptance criteria

- AC-1 Given `GET /api/v1/public/trips`, then no list item has `startCity`; `departureCities` is unchanged.
- AC-2 Given `GET /api/v1/public/trips/:slug`, then the trip has no `startCity`; `departureCities` is unchanged.
- AC-3 Given `openapi.json`, then the public trip schemas no longer list `startCity`; the quote request still
  accepts its optional `startCity` (the lead field), and the lead responses still return it.

## Affected modules

- `src/public/trips/` (response DTOs and mapper)
- `test/public-trips.e2e-spec.ts`, `test/trips-admin.e2e-spec.ts` (its departure-city test also read the public field)
- `openapi.json` (exported again)

## API contract

| Method and path                  | Request   | Responses                                        |
| -------------------------------- | --------- | ------------------------------------------------ |
| `GET /api/v1/public/trips`       | unchanged | `200`: items without `startCity`                 |
| `GET /api/v1/public/trips/:slug` | unchanged | `200`: trip without `startCity`; `404` unchanged |

## Data and transaction behavior

Not applicable: read-only responses; no migration.

## Authorization behavior

No change: both routes stay public, throttled, and return published trips only.

## Error behavior

No change.

## Observability behavior

Not applicable: no new logs or events.

## Release order

- Merge and release only after web `M1-08` is live, so the live site never reads a field that is gone.
- The web then runs `npm run generate:type` to drop `startCity` from its generated types.

## Test evidence

| AC   | Level      | File                            | Test                                                                      |
| ---- | ---------- | ------------------------------- | ------------------------------------------------------------------------- |
| AC-1 | HTTP       | `test/public-trips.e2e-spec.ts` | list items have `departureCities` and no `startCity`                      |
| AC-2 | HTTP       | `test/public-trips.e2e-spec.ts` | detail has `departureCities` and no `startCity`                           |
| AC-3 | Repo check | `npm run openapi:check`         | the exported spec matches; lead tests in `public-lead-capture` still pass |

Red (December 16th, 2026): `public-trips.e2e-spec.ts` 2 failed, 26 passed: the list keys and the detail still
had `startCity`.

Green (December 16th, 2026): `npm run ci:local` lint, format check and typecheck clean; unit 94 files, 1,276 tests
passed; HTTP 799 of 800 passed, and the one failure (`trips-admin` AC-6 expected the public `startCity`) passed
after its update (16 of 16). `openapi.json` exported again and stable (two exports identical); `openapi:check`
passes once it is committed.
