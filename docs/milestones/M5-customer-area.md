# M5 - Customer area

| Field              | Value                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| Repo               | `turaco-api`                                                                                   |
| State              | Built and live                                                                                 |
| Previous milestone | M4                                                                                             |
| Counterpart        | `turaco-web` milestone M5 (this repo goes first: build the endpoint and export `openapi.json`) |
| Standards          | `docs/STANDARDS.md`                                                                            |
| Also read          | `docs/reference/roles-and-permissions.md`, `docs/reference/database.md`                        |

> Section numbers below are explained in `docs/milestones/README.md`.
> Every task in this milestone starts with an approved spec (`docs/specs/<milestone>/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Slices

All built and merged. Open hand checks are in `docs/PROGRESS.md`.

- [M5-01](../specs/M5/M5-01-me-quotes.spec.md): Customer quotes (`/me/quotes`)
- [M5-02](../specs/M5/M5-02-me-itineraries.spec.md): Customer itineraries (`/me/itineraries`)
- [M5-03](../specs/M5/M5-03-me-payments-and-receipts.spec.md): Customer payments and receipts (`/me/payments`)
- [M5-04](../specs/M5/M5-04-booking-requests-customer.spec.md): Booking requests (customer)
- [M5-05](../specs/M5/M5-05-booking-requests-admin.spec.md): Booking requests (staff)
- [M5-06](../specs/M5/M5-06-link-earlier-leads-to-account.spec.md): Link earlier leads to a customer account
- [M5-07](../specs/M5/M5-07-reviews-customer.spec.md): Reviews (customer)
- [M5-08](../specs/M5/M5-08-reviews-moderation-and-public.spec.md): Reviews moderation and public list
- [M5-09](../specs/M5/M5-09-quotations-customer-filter.spec.md): Customer filter on the staff quotations list

---

**Goal:** Customers see only their own information, can request bookings and can review their trips.

**Features covered**

- Customer endpoints for quotes, itineraries, payments and booking requests
- Booking request lifecycle (pending, confirmed, cancelled)
- Link a customer's earlier leads and quotations to their account when the phone or email matches (staff confirm the match)
- Staff booking-request endpoints
- Customer reviews: customers post a rating and text, optionally about a trip; staff publish, reject or feature them; published reviews are public
- In-app notifications (a list in the customer account) wait until after launch (owner, November 9th, 2026); customers see the status on their quotes and booking requests, and the M7 notification module scaffold stays

**Endpoints**

| Method | Path                               | Who                                   | Purpose                                                                                      |
| ------ | ---------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------- |
| GET    | `/me/quotes`                       | customer                              | Own quotations                                                                               |
| GET    | `/me/quotes/:id`                   | customer                              | One own quotation                                                                            |
| GET    | `/me/itineraries`                  | customer                              | Day-by-day plan for own confirmed trips                                                      |
| GET    | `/me/payments`                     | customer                              | Own payment history                                                                          |
| GET    | `/me/payments/:id/receipt`         | customer                              | Download own receipt PDF                                                                     |
| POST   | `/me/booking-requests`             | customer                              | Create a request (trip, hotel or vehicle)                                                    |
| GET    | `/me/booking-requests`             | customer                              | List own requests                                                                            |
| PATCH  | `/me/booking-requests/:id/cancel`  | customer                              | Cancel while pending                                                                         |
| GET    | `/admin/booking-requests`          | staff                                 | List all                                                                                     |
| PATCH  | `/admin/booking-requests/:id`      | sales, admin, operations, super_admin | Confirm, cancel, link to quotation                                                           |
| POST   | `/me/reviews`                      | customer                              | Post a review (it starts as `pending`)                                                       |
| GET    | `/me/reviews`                      | customer                              | Own reviews with their status                                                                |
| PATCH  | `/me/reviews/:id`                  | customer                              | Edit while pending                                                                           |
| DELETE | `/me/reviews/:id`                  | customer                              | Delete while pending                                                                         |
| GET    | `/public/reviews`                  | public                                | Published reviews (trip and featured filters, newest first) and the average rating of a trip |
| GET    | `/admin/reviews`                   | super_admin, admin, sales, operations | List with a status filter                                                                    |
| PATCH  | `/admin/reviews/:id`               | super_admin, admin, sales             | Publish, reject (with a reason) or feature on the landing page                               |
| GET    | `/me/booking-requests/:id`         | customer                              | One own request                                                                              |
| GET    | `/admin/leads/:id/account-matches` | super_admin, admin, sales (own leads) | Customer accounts whose phone or email matches the lead                                      |
| POST   | `/admin/leads/:id/link-user`       | super_admin, admin, sales (own leads) | Link the lead and its quotations to a customer account after staff confirm the match         |

**Business rules**

- Every `/me/*` query is filtered by the logged-in user's id. Never accept a `userId` from the client.
- A customer may only cancel their own `pending` requests.
- A booking request must reference exactly one of trip, hotel or vehicle.
- Reviews: a rating from 1 to 5 and a text of 20 to 1,000 characters; the trip is optional and must be published. One review per customer per trip, and one general review without a trip.
- New and edited reviews are `pending`; only `published` reviews are returned publicly. A customer can edit or delete a review only while it is pending. Staff give a reason when they reject one; the customer sees it.
- When the customer has a completed trip run for that trip linked to their account, `trip_run_id` is set and the review shows a "Travelled with us" badge.
- Public reviews show the first name, the initial of the last name and the city; never the email or phone.
- Limit review posts per customer (for example 5 a day).

**Acceptance criteria**

- With two test customers, neither can read the other's data (try changing ids in URLs)
- Staff see a new booking request immediately
- A new review is not public until staff publish it
- A customer cannot edit or delete another customer's review, or their own once it is published
  **Open questions (reviews)**

- Can guests post reviews (for example after a phone check), or only logged-in customers? Assumed: customers only.
- Can any customer review, or only those with a completed trip? Assumed: any customer, with a "Travelled with us" badge for travellers.
- Photos with reviews, and public staff replies? Assumed: later.
