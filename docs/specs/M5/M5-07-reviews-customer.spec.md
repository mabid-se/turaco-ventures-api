# M5-07 Reviews (customer)

Status: implemented
Repo: api
Related spec: API `M5-08-reviews-moderation-and-public`; decision 23; web M5 customer account
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Implemented: December 3rd, 2026
Notes: `docs/specs/M5/m5-07-reviews-customer.notes.md` (owner Q&A)

## Goal

A signed-in customer posts a review (a rating and a text), about a trip or about Turaco Ventures in general, sees its status, and edits or deletes it while it waits for staff.

## Non-goals

- No guest reviews, photos or staff replies (milestone open questions, assumed later).
- No moderation or public list (M5-08).

## Acceptance criteria

AC-1 Post a review
Given a signed-in customer
When they send `rating` (1 to 5), `text` (20 to 1,000 characters), optional `tripId` and optional `travelMonth` (`YYYY-MM`)
Then the answer is `201` with the review, `status: pending`.

AC-2 Trip must be published
Given an unpublished, archived or unknown trip
When it is sent as `tripId`
Then the answer is `404` `Trip not found`.

AC-3 One per trip, one general
Given the customer already has a review of the Hunza trip (not deleted)
When they post another for Hunza, or a second general review
Then the answer is `409` and nothing is saved.

AC-4 Own list
Given customers Ayesha and Bilal with reviews
When Ayesha lists her reviews
Then she sees only hers, newest first, with `status` and, when rejected, `rejectionReason`.

AC-5 Edit while pending or rejected (Q1)
Given her pending or rejected review
When she changes `rating`, `text` or `travelMonth`
Then it is saved as `pending` with no rejection reason; the trip cannot be changed.

AC-6 Delete while pending or rejected
Given her pending or rejected review
When she deletes it
Then the answer is `204`, it is archived (soft delete), and she may post again for that trip.

AC-7 Locked once published
Given her published review, or another customer's review
When she tries to edit or delete it
Then the answer is `409` for her own, `404` for someone else's.

AC-8 Daily limit
Given a customer who posted 5 reviews in the last 24 hours
When they post another
Then the answer is `429`.

## Affected modules

- New `src/reviews/` module: customer controller, service, DTOs, a pure rules file.
- Prisma: new `Review` model and `review_status` enum.
- No permission change: `reviews:*:own` exist.

## API contract

| Method and path (operation)                        | Request                         | Responses                                       |
| -------------------------------------------------- | ------------------------------- | ----------------------------------------------- |
| `POST /api/v1/me/reviews` (`createMyReview`)       | body (AC-1)                     | `201`, `400`, `401`, `403`, `404`, `409`, `429` |
| `GET /api/v1/me/reviews` (`listMyReviews`)         | `page`, `pageSize`              | `200` `{ data, meta }`, `401`, `403`            |
| `PATCH /api/v1/me/reviews/:id` (`updateMyReview`)  | `rating`, `text`, `travelMonth` | `200`, `400`, `401`, `403`, `404`, `409`        |
| `DELETE /api/v1/me/reviews/:id` (`deleteMyReview`) | none                            | `204`, `400`, `401`, `403`, `404`, `409`        |

Review shape: `id`, `rating`, `text`, `travelMonth`, `trip` (`id`, `slug`, `title`, or `null`), `status`, `rejectionReason`, `travelledWithUs`, `createdAt`, `publishedAt`.

## Data and transaction behavior

- New table `review`: user, trip (nullable), rating, text, travel month, status, rejection reason, featured flag, moderator, published time, timestamps, `deleted_at`.
- The database keeps one live review per customer per trip and one general one (unique rules that skip deleted rows), so two posts at once cannot both pass.
- Migration `m5_07_reviews`: one enum and one new empty table; no data change.
- `trip_run_id` is left out until trip runs exist (Q2).

## Authorization behavior

| Role           | `/me/reviews` (`reviews:*:own`) |
| -------------- | ------------------------------- |
| `customer`     | own reviews only                |
| any staff role | `403`                           |
| guest          | `401`                           |

## Error behavior

| Case                                   | Status | Message                                    |
| -------------------------------------- | ------ | ------------------------------------------ |
| Bad body or `id`                       | `400`  | the standard validation message            |
| Trip or review not found or not theirs | `404`  | `Trip not found` / `Review not found`      |
| Second review for the same trip        | `409`  | `You have already reviewed this trip`      |
| Second general review                  | `409`  | `You have already posted a general review` |
| Edit or delete a published review      | `409`  | `Published reviews cannot be changed`      |
| Over the daily limit                   | `429`  | the standard throttle message              |

## Observability behavior

Post, edit and delete log the review id and user id at `log` level; the text is never logged.

## Decisions (owner, December 3rd, 2026)

- Q1 A: a rejected review can be edited (back to `pending`) or deleted (AC-5, AC-6, AC-7).
- Q2 A: `travelledWithUs` is always `false` until M6 adds trip runs.

## Implementation notes

- Migration `20261203230000_m5_07_reviews`: one enum, one empty table, a rating check and two partial unique indexes (one live review per trip, one general). Applied to the test database only.
- The daily limit counts deleted reviews too, so delete and post again cannot get round it.

## Test evidence

Red (tests before the code): unit 1 file failed (logic module missing); HTTP 10 failed: the routes answered `404`.

Green (after the code): full run, unit 65 files, 923 tests; HTTP 54 files, 535 of 535. Lint, format check and typecheck clean; `openapi:export` only adds paths and schemas (none changed).

| AC    | Level | File                                | Test name                                |
| ----- | ----- | ----------------------------------- | ---------------------------------------- |
| AC-1  | unit  | `src/reviews/reviews.logic.spec.ts` | `rating, text and month rules`           |
| AC-1  | e2e   | `test/me-reviews.e2e-spec.ts`       | `posts a pending review`                 |
| AC-2  | e2e   | `test/me-reviews.e2e-spec.ts`       | `unpublished trip 404`                   |
| AC-3  | e2e   | `test/me-reviews.e2e-spec.ts`       | `second review of a trip or general 409` |
| AC-4  | e2e   | `test/me-reviews.e2e-spec.ts`       | `two customers never see each other's`   |
| AC-5  | e2e   | `test/me-reviews.e2e-spec.ts`       | `edits pending or rejected, now pending` |
| AC-6  | e2e   | `test/me-reviews.e2e-spec.ts`       | `deletes, may post again`                |
| AC-7  | e2e   | `test/me-reviews.e2e-spec.ts`       | `published 409, other's 404`             |
| AC-8  | e2e   | `test/me-reviews.e2e-spec.ts`       | `sixth review in a day 429`              |
| roles | e2e   | `test/me-reviews.e2e-spec.ts`       | `customer allowed, staff 403, guest 401` |
