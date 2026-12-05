# M3 - Content management

| Field              | Value                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------ |
| Repo               | `turaco-api`                                                                                                 |
| Previous milestone | M2                                                                                                           |
| Counterpart        | `turaco-web` milestone M3 (this repo goes first: build the endpoint and export `openapi.json`)               |
| Standards          | `docs/STANDARDS.md`                                                                                          |
| Also read          | `docs/reference/database.md`, `docs/reference/api-conventions.md`, `docs/reference/roles-and-permissions.md` |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M3-01-vendors-crud`
- `M3-01b-vendor-bank-accounts`: several bank accounts or mobile wallets per vendor, read and whole-list replace (decision 33)
- `M3-02-destinations-crud-and-images`: attractions (ordered), captions, season months, travel tips
- `M3-03-hotels-room-types-and-rates`: overlap rule, owner-only cost price
- `M3-04-vehicles-and-rates`
- `M3-05-trips-crud`
- `M3-06-itinerary-inclusions-departures`: seats rule, timed stops
- `M3-07-uploads-presign`
- Web `M3-08-m3-mockups` (owner, December 1st, 2026): the batch 3 mockups of the web content panels, before the web panel slices. Needs no API change. Not this repo's `M3-08-ci-minutes` (the repos number slices separately)
- `M3-08-ci-minutes`: fewer GitHub Actions minutes: one run per push to a pull request instead of two, no run for branch pushes without a pull request or for docs-only changes, a 20 minute limit; Render still deploys `main` after `ci` passes (Tests: n/a, CI configuration; owner, November 30th, 2026, with web `M2-16-ci-minutes`). Built November 30th, 2026 and merged in PR #58; the owner checks in the spec are left
- `M3-09-vendor-code-and-list-filters` (owner, December 1st, 2026, from web `M3-08-m3-mockups` round 1): vendor codes read `TVN-001` (three digits, more after `TVN-999`, so `TVN-1000`; search finds `TVN-007`, `tvn-7` and `tvn7`; no migration, the code is built from `code_number`), and the vendor list's `type` and `city` filters take several values, each included or excluded (owner's list rule of November 26th, 2026, as API `M2-14` did for staff). The destination list (`region`, status) and hotel list (`destinationId`, status) filters join it too (web `M3-08` round 2, approved December 1st, 2026); the vehicle list (`type`, status) and trip list (`category`, `type`, status) filters join it too (web `M3-08` round 3, approved December 2nd, 2026). Needs its approved spec first
- `M3-10-trip-next-departure-and-day-zero` (owner, December 4th, 2026, from web `M3-06-trips-panel` Q1 A and `M3-07-itinerary-inclusions-departures` Q1 A): the admin trips list rows carry the next departure (the earliest upcoming scheduled date, or none), and a trip's itinerary can start at Day 0 ("starts the night before": the bus leaves on the departure date at night, Day 1 is the next day; public trip and customer itinerary dates follow it). Web `M3-06` and `M3-07` wait for it. Built December 5th, 2026 (no migration; Q1 A, a full departure still counts)
- Web `M3-09-phone-field-all-countries` (owner, December 1st, 2026): one phone box with every country in the web forms. Needs no API change (`normalizePhone` takes any code of 1 to 3 digits). Implemented in the web December 5th, 2026. Not this repo's `M3-09-vendor-code-and-list-filters` (the repos number slices separately)

---

**Goal:** Staff maintain all website content and rate cards without developer help.

**Features covered**

- CRUD for destinations (+ images, attractions), trips (+ days, inclusions, images, departures), hotels (+ images, room types and rates), vehicles (+ images, rates), vendors (+ bank accounts and mobile wallets, decision 33)
- Publish/unpublish and archive
- Image upload via presigned URLs
- Slug generation and uniqueness
- Public price visibility flags (trips, hotels, vehicles) and featured flags (destinations, trips)
- Website content fields (owner, November 9th, 2026; returned publicly from M1-08): image captions, timed stops per trip day, destination season months and travel tips list, attraction order
- Owner-only vendor cost price on hotel and vehicle rates (decision 30)
- Vendor bank accounts and mobile wallets (decision 33): `GET /admin/vendors/:id/bank-accounts` for `super_admin`, `operations` and `accounts`; `PUT /admin/vendors/:id/bank-accounts` (replace the whole ordered list; removed rows are archived) for `super_admin` and `accounts`; `sales` and `admin` have no access

**Endpoints (pattern repeated per resource)**

| Method | Path                    | Purpose                          |
| ------ | ----------------------- | -------------------------------- |
| GET    | `/admin/{resource}`     | List with filters and pagination |
| POST   | `/admin/{resource}`     | Create                           |
| GET    | `/admin/{resource}/:id` | Read one                         |
| PATCH  | `/admin/{resource}/:id` | Update                           |
| DELETE | `/admin/{resource}/:id` | Archive (soft delete)            |

Resources: `destinations`, `trips`, `hotels`, `vehicles`, `vendors`.

Extra endpoints:

| Method | Path                                                 | Purpose                                                                                                            |
| ------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| PUT    | `/admin/trips/:id/days`                              | Replace the itinerary (ordered days, each with its timed stops)                                                    |
| PUT    | `/admin/trips/:id/inclusions`                        | Replace inclusions and exclusions                                                                                  |
| POST   | `/admin/trips/:id/departures`                        | Add a departure                                                                                                    |
| PATCH  | `/admin/departures/:id`                              | Update seats, price, status                                                                                        |
| POST   | `/admin/hotels/:id/room-types`                       | Add a room type                                                                                                    |
| POST   | `/admin/room-types/:id/rates`                        | Add a rate (dates optional)                                                                                        |
| POST   | `/admin/vehicles/:id/rates`                          | Add a rate (dates optional)                                                                                        |
| POST   | `/admin/uploads/presign`                             | Get a temporary upload URL for an image                                                                            |
| PUT    | `/admin/destinations/:id/attractions`                | Replace the attractions (ordered list)                                                                             |
| PUT    | `/admin/{resource}/:id/images`                       | Replace the image list (url, caption, order) of a destination, trip, hotel or vehicle; removed images are archived |
| PATCH  | `/admin/room-types/:id`                              | Rename, change capacity or archive a room type                                                                     |
| PATCH  | `/admin/hotel-rates/:id`, `/admin/vehicle-rates/:id` | Change or archive a rate (price, cost price, dates)                                                                |

**Business rules**

- Slugs are lowercase, unique, generated from the title; changing a title does not silently break old links (keep the old slug unless staff edits it).
- A hotel or vehicle can have only one "always valid" rate (no dates). Date ranges for the same item must not overlap.
- Archived items stay in old quotations but disappear from public lists and new quotations.
- `seats_taken` can never exceed `seats_total`.
- The admin trip form includes `best_season` and `card_note` (added for the public trip card in M1-07).
- Rates: `price_per_night` and `price_per_day` are customer sell prices (the public "From" price). The optional `cost_price` (what the vendor charges) is read and written only by `super_admin` and never returned to other roles or public endpoints (owner, November 9th, 2026).
- Season months are exactly twelve values; a stop has a time (`HH:mm`) and a short label; travel tips and stops keep the order staff give them.
- Upload only JPEG, PNG or WebP, with a size limit (for example 5 MB).

**Acceptance criteria**

- An operations user can create and publish a full trip (5-day itinerary, inclusions, 2 departures) using only the API
- Overlapping rate dates are rejected with a clear message
- A sales or admin user can read but not change these resources
- No response to a non-`super_admin` user contains `cost_price`
