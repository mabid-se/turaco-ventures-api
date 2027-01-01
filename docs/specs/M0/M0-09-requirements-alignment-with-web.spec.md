# M0-09 Requirements alignment with the web (November 2026)

Status: implemented
Approved: November 9th, 2026
Repo: api
Related spec: web `M0-16-requirements-alignment-with-api` (same decisions, web side); notes `docs/specs/M1/m1-web-mockup-alignment.notes.md`
Tests: n/a (documentation only; no code, schema, endpoint or test changes in this slice)

## Goal

Bring the API requirements, milestones, reference files and progress in line with the approved web mockups, the web repo and the owner's decisions of November 9th, 2026, and plan the API slice the remaining web M1 pages need, so every later slice is specified from one consistent source.

## Non-goals

- No Prisma schema, migration, DTO, endpoint or test. The public changes are built in `M1-08-public-listing-and-quote-parity`; the rest in the M2 to M7 slices named below.
- No change to work already built (M0, M1-01 to M1-07).
- No change to sections 15 and later (agent guide, standards) beyond correcting stale commands.

## Owner decisions recorded (November 9th, 2026)

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **The API owns auth.** Better Auth runs in NestJS on Neon (Prisma): `user` (role, is_active), `session`, `account`, `staff_invite`. The web uses the Better Auth client and rewrites `/api/auth/*` and logged-in `/api/v1/*` calls to the API, so the cookie stays first-party on the web domain; Better Auth's trusted origins and CORS list the web origins. `GET /me` is the session source for the web. |
| D2  | **Room types are public; room type is optional on hotel requests.** Public hotel cards return `roomTypes` (id, name, capacity). A hotel request needs a hotel, rooms (1 or more) and both dates; `roomTypeId` is optional and, when sent, must belong to the hotel.                                                                                                                                         |
| D3  | **Hotel and vehicle cards return `images[]`** (keeping `coverImageUrl`), and destination detail `hotels` use the same card shape as `GET /public/hotels` (amenities, `startingPrice`, images, room types). Decided November 8th, 2026; now scheduled in M1-08.                                                                                                                                              |
| D4  | **New content fields:** an optional `caption` on destination, trip, hotel and vehicle images; ordered `stops` per trip day (`time` as `HH:mm` Pakistan local time, `label`); `season_months` on destinations (12 values: `best`, `possible`, `closed`) with `bestSeason` derived from the best months; `travel_tips` as a list of lines; `sort_order` on attractions.                                       |
| D5  | **Operations** reads leads, quotations, booking requests (CRU as now) and reviews; **no access to payments**. The permissions matrix changes from R to `-` for operations on payments; M6 already says so.                                                                                                                                                                                                  |
| D6  | **Vendor cost:** `hotel_rate.price_per_night` and `vehicle_rate.price_per_day` are the customer sell prices (the public "From" price). Rates get an optional `cost_price`, read and written only by `super_admin` (owner), never returned to other roles or public endpoints. Built with the M3 rate endpoints; the M4-02 margin formula uses both.                                                         |
| D7  | **In-app notifications move to after launch.** No `/me/notifications` in M5; the M7 notification module scaffold stays.                                                                                                                                                                                                                                                                                     |

Agent defaults (the owner can overrule when approving): `GET /public/trips?type=scheduled` and `type=flexible` also return trips of type `both`; `GET /public/trips` accepts `sort=next_departure` (trips with a future departure first, by date, then the rest by `sort_order`, title), default order unchanged; the website uses the API enum values and needs no mapping for the mockups' short values (the November 8th note is updated); date-only fields (`travelStartDate`, departure `startDate`) are `YYYY-MM-DD` Pakistan calendar days, written into section 8.

## Acceptance criteria

AC-1 (Auth)
Given decisions 6 and 13, section 3, section 6.1 and the M2 milestone,
When a reader looks up login and sessions,
Then they find D1, including the rewrite through the web domain, trusted origins, and `GET /me` as the web's session source.

AC-2 (M1 public contract)
Given the M1 milestone, section 9 M1 and section 6,
When a reader compares them with the approved mockups,
Then D2 to D4 and the agent defaults are listed as M1-08 work, the hotel request rule says room type is optional, and the slice list has `M1-08-public-listing-and-quote-parity`.

AC-3 (Content management)
Given the M3 milestone and section 9 M3,
When a reader looks up the admin endpoints,
Then they include the D4 fields, attraction and image management (attach, caption, reorder, archive), room type and rate update and archive, and the owner-only `cost_price` (D6).

AC-4 (Permissions)
Given section 7 (`docs/reference/roles-and-permissions.md`) and the M6 endpoint table,
When a reader checks operations on payments,
Then both say no access (D5).

AC-5 (Endpoints the web needs)
Given the M2, M4, M5, M6 and M7 milestones,
When a reader looks for the web features without an endpoint,
Then they find: M2 `GET /admin/dashboard` (counts) and the invite accept flow; M4 `GET /admin/staff/options` (id and name for assignment; sales and super_admin) and `POST /admin/quotations/:id/duplicate`; M5 `GET /me/booking-requests/:id` and the lead-to-account match endpoints (named, detailed in the M5 slice); M6 `GET/POST/PATCH /admin/expense-categories` and `GET /admin/payments/:id/whatsapp-text`; M7 CORS `exposedHeaders: ["x-request-id"]`. D7 is recorded in M5.

AC-6 (Stale text)
Given `requirements-full.md`,
When a reader checks it against the repos,
Then the hand-over uses `npm run generate:type` and `../turaco-ventures-api/openapi.json`, the `quotation.type` column lists `custom`, the `trip` row lists `best_season` and `card_note`, and the M3 trip form rule about `best_season` and `card_note` is in section 9.

AC-7 (Progress)
Given `docs/PROGRESS.md` and the November 8th notes,
When a reader opens Next,
Then M1-08 is the next task (before the web's hotels, transport, destination and quote pages), D1 to D7 are under Decisions, and the notes say the enum mapping is not needed.

AC-8 (One source of truth)
Given `requirements-full.md` and its extracts (`docs/reference/*.md`, `docs/milestones/*.md`),
When their shared sections are compared line by line (ignoring table padding),
Then they say the same thing, and every changed file passes Prettier.

## Affected modules

Documentation only: `docs/requirements-full.md`, `docs/reference/database.md`, `api-conventions.md`, `roles-and-permissions.md`, `overview-and-decisions.md`, `docs/milestones/M1` to `M7`, `docs/specs/M1/m1-web-mockup-alignment.notes.md`, `docs/PROGRESS.md` and this spec.

## API contract

Not applicable in this slice: no endpoint changes. The future contract it documents:

| Endpoint                                                                                                                     | Change documented                                                                         | Built in |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | -------- |
| `GET /public/hotels`, `GET /public/destinations/:slug`                                                                       | Card parity: `images[]` with captions, amenities, `startingPrice`, `roomTypes`            | M1-08    |
| `GET /public/vehicles`                                                                                                       | `images[]` with captions                                                                  | M1-08    |
| `GET /public/destinations`, `/:slug`                                                                                         | `seasonMonths`, derived `bestSeason`, `travelTips[]`, ordered attractions, image captions | M1-08    |
| `GET /public/trips`, `/:slug`                                                                                                | `both` in the type filter, `sort=next_departure`, image captions, day `stops`             | M1-08    |
| `POST /public/quote-requests`                                                                                                | `roomTypeId` optional for hotel requests                                                  | M1-08    |
| `/admin/*` content, rates                                                                                                    | D4 fields, attractions and images, owner-only `cost_price`                                | M3       |
| `/admin/dashboard`, invites, staff options, duplicate, `/me/booking-requests/:id`, expense categories, payment WhatsApp text | New                                                                                       | M2 to M6 |

## Data and transaction behavior

Not applicable: no migration in this slice. Documented for later: new columns `caption` (four image tables), `season_months`, `travel_tips` as `text[]`, `attraction.sort_order`, `hotel_rate.cost_price`, `vehicle_rate.cost_price`; new table `trip_day_stop` (trip_day_id, sort_order, time, label).

## Authorization behavior

Not applicable in this slice. Documented for later: D1, D5, D6 (`cost_price` only for `super_admin`).

## Error behavior

Not applicable in this slice. Documented for later: a `roomTypeId` that does not belong to the chosen hotel stays a 400 field error.

## Observability behavior

Not applicable in this slice.

## Follow-up slices

`M1-08-public-listing-and-quote-parity` (next), M2 auth per D1, M3 content CRUD with D4 and D6, M4 to M7 endpoints in AC-5. Each gets its own spec and strict TDD.

## Test evidence

Tests: n/a (documentation only).

| AC   | Check                                                                                                                                                                                                             | Result                    |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| AC-1 | Decisions 6 and 26, section 3 auth row, section 6.1 `user` row, section 8 CORS line, M2 feature line                                                                                                              | Pass (November 9th, 2026) |
| AC-2 | M1 slice `M1-08`, endpoint purposes, card and content-field rules, type filter and sort rule, hotel request rule with optional room type                                                                          | Pass (November 9th, 2026) |
| AC-3 | M3 features, extra endpoints (attractions, images, room types, rates), rules for `cost_price`, season months and stops, acceptance criterion on `cost_price`                                                      | Pass (November 9th, 2026) |
| AC-4 | Section 7 payments row (operations `-`) and note; M6 rule                                                                                                                                                         | Pass (November 9th, 2026) |
| AC-5 | M2 dashboard and invite endpoints, M4 staff options and duplicate, M5 booking request detail, lead match endpoints and notifications note, M6 categories and WhatsApp text, M7 audit log endpoint and CORS header | Pass (November 9th, 2026) |
| AC-6 | Hand-over in section 9 and `docs/milestones/README.md`, `quotation.type` with `custom`, `trip` row with `best_season` and `card_note`, M3 rule in section 9                                                       | Pass (November 9th, 2026) |
| AC-7 | `docs/PROGRESS.md` Done, Next (M1-08 first) and Decisions; November 8th notes updated                                                                                                                             | Pass (November 9th, 2026) |
| AC-8 | Script comparing every extract (`docs/reference/*.md`, `docs/STANDARDS.md`, `docs/specs/README.md`) and every milestone body with `requirements-full.md`, ignoring table padding: no differences                  | Pass (November 9th, 2026) |
| AC-8 | `npx prettier --check` on every changed file                                                                                                                                                                      | Pass (November 9th, 2026) |

Also brought back in line by AC-8: section 2 now numbers decisions as the extract does (24 public destinations, 25 pricing rollout), and sections 3, 5, 11 and 16 take the extracts' newer text; the security checklist keeps the owner-only cost line that only `requirements-full.md` had. `docs/STANDARDS.md` was reformatted by Prettier (JSON arrays on one line) so its code blocks match section 16; no rule changed.
