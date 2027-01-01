# M5-08 Reviews moderation and public list

Status: implemented
Repo: api
Related spec: API `M5-07-reviews-customer`; decision 23; web M5 admin reviews and public review sections
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Implemented: December 3rd, 2026
Notes: `docs/specs/M5/m5-08-reviews-moderation-and-public.notes.md` (owner Q&A)

## Goal

Staff publish, reject (with a reason) or feature customer reviews. Visitors see published reviews, filtered by trip or featured, with a trip's average rating.

## Non-goals

- Staff do not edit a customer's text, and do not post reviews themselves.
- No rating on the public trip cards or detail (the web calls the list with the trip filter).

## Acceptance criteria

AC-1 Admin list
Given reviews of each status
When staff call the list with `status` (several values, include or exclude, as M2-13), `tripId` or `featured`
Then matching rows come back, newest first, with the customer (`id`, `name`, `email`, `image`) and the moderator.

AC-2 Publish
Given a pending or rejected review
When staff send `status: published`
Then it is published, `publishedAt` and the moderator are set, and it appears publicly.

AC-3 Reject with a reason
Given a pending or published review
When staff send `status: rejected` with `rejectionReason` (5 to 300 characters)
Then it is rejected, no longer public, and loses its featured flag; no reason answers `400`.

AC-4 Feature
Given a published review
When staff send `isFeatured: true` (or `false`)
Then it is saved; featuring a review that is not published answers `409`.

AC-5 Public list shows published only
Given pending, rejected, archived and published reviews
When anyone calls the public list
Then only published ones come back, newest published first, paginated.

AC-6 Public filters and average
Given published reviews of the Hunza trip
When the public list is called with `trip=<slug>`
Then only Hunza reviews come back and `summary` has `averageRating` (one decimal) and `count`; `featured=true` returns featured ones only.

AC-7 Privacy
Given a published review by Ayesha Khan from Lahore
When it is read publicly
Then the author is `Ayesha K.` with city `Lahore`; email, phone and user id never appear.

## Affected modules

- `src/reviews/`: admin controller and service.
- New public controller `src/public/reviews/` (throttled like other public routes).
- No migration and no permission change.

## API contract

| Method and path (operation)                          | Request                                                          | Responses                                     |
| ---------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------- |
| `GET /api/v1/admin/reviews` (`listReviews`)          | `status`, `statusMode`, `tripId`, `featured`, `page`, `pageSize` | `200` `{ data, meta }`, `400`, `401`, `403`   |
| `PATCH /api/v1/admin/reviews/:id` (`moderateReview`) | `status`, `rejectionReason`, `isFeatured` (optional)             | `200`, `400`, `401`, `403`, `404`, `409`      |
| `GET /api/v1/public/reviews` (`listPublicReviews`)   | `trip`, `featured`, `page`, `pageSize`                           | `200` `{ data, meta, summary }`, `400`, `429` |

Public row: `id`, `rating`, `text`, `travelMonth`, `author` (`displayName`, `city`), `trip` (`slug`, `title`, or `null`), `travelledWithUs`, `publishedAt`. `summary` is `null` without a trip filter.

## Data and transaction behavior

- Moderation is one update with a condition on the current status, so two staff at once cannot both win.
- Staff cannot set a review back to `pending`; a customer edit does that (M5-07 Q1).
- An unknown trip slug on the public list returns an empty list, not `404`.

## Authorization behavior

| Role                            | Admin list | Moderate | Public list |
| ------------------------------- | ---------- | -------- | ----------- |
| `super_admin`, `admin`, `sales` | yes        | yes      | anyone      |
| `operations`                    | yes        | `403`    | anyone      |
| `accounts`, `customer`          | `403`      | `403`    | anyone      |
| guest                           | `401`      | `401`    | anyone      |

## Error behavior

| Case                           | Status | Message                                  |
| ------------------------------ | ------ | ---------------------------------------- |
| Bad query, body or `id`        | `400`  | the standard validation message (AC-3)   |
| Review missing or archived     | `404`  | `Review not found`                       |
| Feature a review not published | `409`  | `Only published reviews can be featured` |
| Over the public limit          | `429`  | the standard throttle message            |

## Observability behavior

Each moderation logs the review id, the new status and the actor id at `log` level; review text and names are never logged.

## Assumptions

- A customer with no last name shows the first name only; no city shows `null`.

## Implementation notes

- Admin filters: `status` with `statusMode`, `tripId` (several), `featured`.
- The public list leaves out reviews of trips that are no longer published, so it never reveals unpublished content.
- Rejecting a published review also clears `publishedAt`.

## Test evidence

Red (tests before the code): unit 1 file failed (logic module missing); HTTP 8 failed: the routes answered `404`.

Green (after the code): full run, unit 65 files, 923 tests; HTTP 54 files, 535 of 535. Lint, format check and typecheck clean; `openapi:export` only adds paths and schemas (none changed).

| AC    | Level | File                                          | Test name                                |
| ----- | ----- | --------------------------------------------- | ---------------------------------------- |
| AC-1  | e2e   | `test/admin-reviews.e2e-spec.ts`              | `status, trip and featured filters`      |
| AC-2  | e2e   | `test/admin-reviews.e2e-spec.ts`              | `publish makes it public`                |
| AC-3  | e2e   | `test/admin-reviews.e2e-spec.ts`              | `reject needs a reason, unfeatures`      |
| AC-4  | unit  | `src/reviews/review-moderation.logic.spec.ts` | `allowed changes and featuring`          |
| AC-5  | e2e   | `test/public-reviews.e2e-spec.ts`             | `published only, newest first`           |
| AC-6  | e2e   | `test/public-reviews.e2e-spec.ts`             | `trip filter with average; featured`     |
| AC-7  | unit  | `src/reviews/reviews.logic.spec.ts`           | `display name is first name and initial` |
| AC-7  | e2e   | `test/public-reviews.e2e-spec.ts`             | `no email, phone or user id`             |
| roles | e2e   | `test/admin-reviews.e2e-spec.ts`              | `each role allowed or forbidden`         |
