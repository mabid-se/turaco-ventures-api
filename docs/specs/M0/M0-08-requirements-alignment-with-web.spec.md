# M0-08 Requirements alignment with the web mockups

Status: implemented
Implemented: October 25th, 2026 (documentation only)
Repo: api
Related spec: web `M0-11-m1-mockups` (approved M1 mockups)
Tests: n/a (documentation only; no code, schema or endpoint changes in this slice)

## Goal

Bring the API requirements in line with the owner's decisions of October 24th and 25th, 2026 and with the approved M1 web mockups, so every later API slice (M1, M3, M4, M5) is specified from one consistent source and the web can be built from the same contract.

## Non-goals

- No Prisma schema, migration, endpoint, DTO or test. Each change is built later in the slice named under "Follow-up slices".
- No change to M0 work already built (config, database, errors, OpenAPI, health, deploy).
- No decision on the open review questions; they stay open in the M5 milestone.
- No change to section 14 (open items) or section 15 and later (agent guide, standards).

## Acceptance criteria

AC-1 (Quote requests)
Given `docs/requirements-full.md` sections 6 and 9 and the M1 milestone,
When a reader looks up a website quote request,
Then it has a request type (trip, hotel, transport, general), preferred contact (WhatsApp default or call), trip and departure, `destination_id` or destination text, `start_city` (trip start or transport pickup), optional travel dates, chosen hotels and vehicles as `lead_item` rows (room type, rooms and vehicles may be empty on a trip request), and the rules for each request type.

AC-2 (Duplicates and retries)
Given the same documents,
When a reader looks up repeat requests,
Then phone is stored as E.164, a repeat of an open website request (same phone, request type, item and start date; `new` to `negotiating`) gets 409 and saves nothing but a system note on the open lead, and a `submission_key` makes a retry return the first response (decision 21).

AC-3 (Quotes)
Given section 6.4, section 10 and the M1 and M4 milestones,
When a reader looks up quotations,
Then a quotation has a type (trip, hotel, transport) and a level (quick from the website, detailed by staff), trip lines are priced from the departure's price override or the trip's base price, and slice `M1-05-quick-quotes` builds quick quotes.

AC-4 (Vehicles and categories)
Given section 6,
When a reader looks up vehicle types and trip categories,
Then vehicle types are car, van (Hiace), jeep (4x4), coaster and bus, and trip categories are the final seven, a list per trip and one per lead, with `custom` for leads only.

AC-5 (Public content)
Given sections 6.2 and 6.3, the M1 and M3 milestones and decision 22,
When a reader compares them with the approved mockups,
Then hotels and vehicles have image tables; trips have `is_price_public`, `is_featured`, `start_city`, `schedule_label` and `highlights`; itinerary days have meals, overnight place and travel time; destinations have `summary`, `is_featured` and a fixed region list; vehicles have `description` and `features`.

AC-6 (Public lists)
Given the M1 endpoints table and business rules,
When a reader looks up the public lists,
Then trips filter by category, type, destination and featured, destinations by search, region and featured, hotels by destination and vehicles by type; hidden prices come back as `null` ("Price on request" on the site); enum values are the ones the website uses in links.

AC-7 (Customer reviews)
Given sections 6.4, 6.6 and 7, decision 23 and the M5 milestone,
When a reader looks up reviews,
Then there is a `review` table with statuses `pending`, `published` and `rejected`, a permissions row, the M5 endpoints, rules and acceptance criteria, slices `M5-07` and `M5-08`, and the open questions.

AC-8 (One source of truth)
Given `docs/requirements-full.md` and the files extracted from it (`docs/reference/*.md` and `docs/milestones/*.md`),
When their shared sections are compared line by line (ignoring table padding),
Then they say the same thing, and every changed file passes Prettier.

## Affected modules

Documentation only:

- `docs/requirements-full.md`: decisions 12, 21, 22 and 23; sections 6.2 to 6.6, 7, 9 (M1, M3, M4, M5) and 10.
- `docs/reference/database.md`, `docs/reference/overview-and-decisions.md`, `docs/reference/quotation-pricing.md`, `docs/reference/roles-and-permissions.md`.
- `docs/milestones/M1-public-api-and-lead-capture.md`, `M3-content-management.md`, `M4-leads-and-quotations.md`, `M5-customer-area.md`.
- `docs/PROGRESS.md` (decision notes) and this spec.

## API contract

Not applicable in this slice: no endpoint changes. The documented future contract it sets:

| Endpoint                                           | Change documented                                                                                  | Built in     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------ |
| `GET /public/destinations`                         | Featured filter                                                                                    | M1-01        |
| `GET /public/trips`, `GET /public/trips/:slug`     | Destination and featured filters; images; price only when public                                   | M1-02        |
| `GET /public/hotels`, `GET /public/vehicles`       | Images; destination and type filters                                                               | M1-03        |
| `POST /public/quote-requests`                      | Request types, travel dates, `start_city`, `destination_id`, `submission_key`, 409 for a duplicate | M1-04        |
| Quick quote after a request                        | Trip, hotel and transport quick quotes                                                             | M1-05        |
| `/admin/*` content                                 | Hotel and vehicle images; price and featured flags                                                 | M3           |
| `/me/reviews`, `/public/reviews`, `/admin/reviews` | New                                                                                                | M5-07, M5-08 |

## Data and transaction behavior

Not applicable in this slice: no migration. Documented for later: new tables `lead_item`, `hotel_image`, `vehicle_image` and `review`; new columns on `lead`, `trip`, `trip_day`, `destination`, `vehicle` and `quotation` (`type`, `level` instead of `is_auto_generated`); the duplicate check and the lead insert run in one transaction locked per phone number; unique `lead.submission_key`; index `lead (phone, status)`.

## Authorization behavior

Not applicable in this slice. Documented for later: public lists and the quote form stay public; reviews are posted by customers (own only, edit or delete while pending) and moderated by `super_admin` and `sales`, with read access for `operations`.

## Error behavior

Not applicable in this slice. Documented for later: 400 for the per-type quote request rules and review limits (rating 1 to 5, text 20 to 1,000 characters); 409 only for a duplicate quote request, in the standard error shape, repeating only what the visitor sent; 429 from the existing rate limits.

## Observability behavior

Not applicable in this slice. Documented for later: the duplicate check adds a system `lead_note` on the open lead; logs never contain phone numbers, emails or review text.

## Owner decisions recorded

| Date               | Decision                                                                                            | Where                                     |
| ------------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| October 24th, 2026 | Preferred contact (WhatsApp or call) on leads                                                       | Section 6.4, M1                           |
| October 25th, 2026 | Travel dates; three quote types with quick and detailed levels; 4x4 vehicles; seven trip categories | Decision 12, sections 6 and 10, M1, M4    |
| October 25th, 2026 | Thank-you message on the quote page; duplicate requests refused; submission key                     | Decision 21, section 6.4, M1              |
| October 25th, 2026 | Public content fields and filters from the approved mockups                                         | Decision 22, sections 6.2 and 6.3, M1, M3 |
| October 25th, 2026 | Customer reviews                                                                                    | Decision 23, sections 6.4, 6.6 and 7, M5  |

## Follow-up slices

`M1-01` to `M1-05` (public content, quote requests, duplicates, quick quotes), `M3` content CRUD (images, flags), the M4 quotation slices (quote types and levels, staff review of quick quotes), `M5-07-reviews-customer` and `M5-08-reviews-moderation-and-public`. Each gets its own spec and strict TDD.

## Open questions

The review questions stay open in `docs/milestones/M5-customer-area.md` and do not block this slice: guests or customers only, any customer or travellers only, and photos or staff replies. They must be answered before `M5-07` is approved.

## Test evidence

Tests: n/a (documentation only).

| AC           | Check                                                                                                                                                                       | Result                    |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| AC-1 to AC-7 | Each item found in `requirements-full.md` and in its extract (database, decisions, roles, milestones)                                                                       | Pass (October 25th, 2026) |
| AC-8         | Line-by-line comparison of every shared section between `requirements-full.md` and `docs/reference/*.md` and `docs/milestones/*.md`, ignoring table padding: no differences | Pass (October 25th, 2026) |
| AC-8         | `npx prettier --check` on every changed file                                                                                                                                | Pass (October 25th, 2026) |
