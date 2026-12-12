# M7-08 Visitor log

Status: implemented
Approved: December 12th, 2026 (owner, in chat: "approved, mark all four specs approved").
Repo: api
Related spec: web `M7-08-visitor-log` (draft; its proposed contract matches this one), web `M7-10-region-consent-banner`;
API `M2-12-client-ip-behind-proxies`. Decisions also in `docs/reference/open-items.md`.
Drafted: December 12th, 2026. Owner's answers the same day: Q1 A, Q2 A, Q3 A ("keep the suggestions"). Notes: `m7-08-visitor-log.notes.md`.
Implemented: December 13th, 2026 (branch `M7-08-VisitorLog`).

## Goal

The website reports each new visit, the API saves it with the visitor's IP, approximate location and user, and
`super_admin` and `admin` list the visits to see where ad traffic comes from and spot one address flooding the site.

## Non-goals

- Refused requests and IP blocks (`M7-09`). Charts, totals, CSV export, per-page tracking after the first page.
- The consent banner and which pages report (web `M7-08` Q2, web `M7-10`).
- Deleting or editing visits: kept permanently (owner, November 21st, 2026).

## Acceptance criteria

- AC-1 Given a guest, when the site sends `POST /public/visits` with a new visit id, then one visit is saved with
  the time, the IP the API reads itself, the first page, the referrer, the `utm_*` tags and the user agent; `204`.
- AC-2 Given a signed-in visitor (session cookie), then the visit also stores that user; a `userId` in the body is
  rejected by validation (`400`), never trusted.
- AC-3 Given the IP is in the DB-IP file, then the visit stores country code and name, province, city, latitude and
  longitude; an unknown or private IP stores the visit with an empty location.
- AC-4 Given the same visit id is sent again, then nothing new is saved and the answer is still `204`.
- AC-5 Given a user agent of a known crawler (for example Googlebot or bingbot), then the visit is saved and marked
  as a bot.
- AC-6 Given `GET /admin/visits`, then visits come newest first, 20 a page, without bots unless `includeBots=true`,
  each with the user's name and email or `null` for a guest.
- AC-7 Given filters `from`, `to` (Pakistan days), `visitor` (`guest` or `registered`), `country`, `city`, `campaign`,
  `ip` and `q` (name or email), then only matching visits are listed; filters combine.
- AC-8 Given one IP sends more than 30 reports a minute, then it gets `429` and nothing more is saved that minute.
- AC-9 Given a deploy, then the build downloads the current month's DB-IP City Lite file (last month's on the 1st);
  a failed download never fails the deploy (Q2 A).

## Affected modules

- New `src/visits/`: public and admin controllers, service, `visits.logic.ts` (location shape, bot check, filters).
- `src/auth/permissions.ts`: new key `visits:read`.
- New `src/tools/geoip/` download step; `render.yaml` build command; new dependency `maxmind` (owner approved,
  November 21st, 2026).

## API contract

| Method and path                       | Request                                                                                                        | Responses                      |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `POST /public/visits` (`reportVisit`) | `visitId` (UUID), `path` (up to 500), `referrer?`, `utmSource?`, `utmMedium?`, `utmCampaign?` (each up to 200) | `204`; `400`; `429`            |
| `GET /admin/visits` (`listVisits`)    | AC-7 filters, `includeBots`, `page`, `pageSize` (default 20)                                                   | `200` paged list; `401`; `403` |

A list row: `id`, `startedAt`, `ip`, `location` (`countryCode`, `country`, `province`, `city`, `latitude`,
`longitude`, or `null`), `path`, `referrer`, `utmSource`, `utmMedium`, `utmCampaign`, `isBot`, `user` (`id`, `name`,
`email`, `image` or `null`). `openapi.json` gains 2 paths.

## Data and transaction behavior

- Migration `m7_08_visits`: one new table `visit` (additive, no change to existing data). Indexes on start time,
  IP and user.
- The visit id is unique, so a repeat (AC-4) is skipped by the database, also when two arrive at once.
- The user agent is stored as sent (up to 500 characters); the bot flag is set once, when saved.
- No soft delete: visits are a log, never edited or removed.

## Authorization behavior

| Route                 | Allowed                                | Refused                                                          |
| --------------------- | -------------------------------------- | ---------------------------------------------------------------- |
| `POST /public/visits` | anyone (public, throttled, AC-8)       | none                                                             |
| `GET /admin/visits`   | `super_admin`, `admin` (`visits:read`) | `sales`, `operations`, `accounts`, `customer` `403`; guest `401` |

## Error behavior

- `400` for a bad visit id, a missing path or a field too long (single error shape, section 8).
- A failed location lookup never fails the report (AC-3).

## Observability behavior

- No log line per visit (the table is the record). One start-up line: the DB-IP file's month, or a warning when it
  is missing (Q2).
- No audit entry: reading the log changes nothing.

## Decisions (owner, December 12th, 2026)

- Q1 A: build now; release only after the web's part of M2-12 (its `proxy.ts` sends the client-IP header) is live.
- Q2 A: a failed DB-IP download never fails the deploy; visits save with an empty location and a start-up warning.
- Q3 A: bots are found with our own short list of crawler words; no new package.

## Test evidence

Plan:

| AC         | Level | File                                  | Test                                        |
| ---------- | ----- | ------------------------------------- | ------------------------------------------- |
| AC-3       | Unit  | `src/visits/visits.logic.spec.ts`     | lookup maps to location; unknown is empty   |
| AC-5       | Unit  | `src/visits/visits.logic.spec.ts`     | crawler user agents are bots                |
| AC-1, AC-2 | HTTP  | `test/visits-public.e2e-spec.ts`      | guest and signed-in visit; `userId` refused |
| AC-4       | HTTP  | `test/visits-public.e2e-spec.ts`      | repeated visit id saves once                |
| AC-8       | HTTP  | `test/visits-public.e2e-spec.ts`      | 31st report in a minute gets `429`          |
| AC-6, AC-7 | HTTP  | `test/visits-admin.e2e-spec.ts`       | order, bots hidden, each filter             |
| roles      | HTTP  | `test/role-matrix.e2e-spec.ts`        | only `super_admin` and `admin` read         |
| AC-9       | Unit  | `src/tools/geoip/geoip.logic.spec.ts` | file name for this month and on the 1st     |

Red (December 13th, 2026):

- Unit files failed to load (`visits.logic`, `geoip.logic`, `download-geoip` did not exist); HTTP files failed with
  no `GeoIpService` and no `visit` table (`prisma.visit` undefined).

Green (December 13th, 2026, `npm run test:coverage`, local test database):

- New: unit 27 (`visits.logic` 19, `geoip.logic` 4, `download-geoip` 4); HTTP 42 (`visits-public` 16, `visits-admin` 26).
- Full run: unit 1203 of 1203 (91 files); HTTP 755 of 755 (74 files). Merged coverage lines 97.19%, branches 89.97%.
- Lint, format check and typecheck clean; `openapi.json` exported (2 new paths, 6 new schemas, nothing changed).
- By hand: the real December file downloaded in 7 seconds; `39.32.0.1` gave Islamabad, Pakistan, a private
  address gave no location; loading it added 126 MB of memory.

## Implementation notes

- Migration `20261213120000_m7_08_visits`, applied to the test database only; `prisma migrate diff` shows no drift.
- The HTTP tests replace the location lookup with a fake (the file is outside data, like email); the app never
  loads the 125 MB file in the test environment.
- AC-2: `userId` is declared on the request with "must be empty", so sending one answers `400` (hidden in Swagger).
- `npm run geoip:download` runs in Render's build after `nest build`; it always exits 0 (Q2 A). The file lives in
  `data/geoip/` (git-ignored); the runbook explains the log lines.
