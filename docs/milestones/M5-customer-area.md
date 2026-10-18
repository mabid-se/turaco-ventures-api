# M5 - Customer area

| Field | Value |
|---|---|
| Repo | `turaco-api` |
| Previous milestone | M4 |
| Counterpart | `turaco-web` milestone M5 (this repo goes first: build the endpoint and export `openapi.json`) |
| Standards | `docs/STANDARDS.md` |
| Also read | `docs/reference/roles-and-permissions.md`, `docs/reference/database.md` |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M5-01-me-quotes`
- `M5-02-me-itineraries`
- `M5-03-me-payments-and-receipts`
- `M5-04-booking-requests-customer`
- `M5-05-booking-requests-admin`
- `M5-06-link-earlier-leads-to-account`

---

**Goal:** Customers see only their own information and can request bookings.

**Features covered**
- Customer endpoints for quotes, itineraries, payments and booking requests
- Booking request lifecycle (pending, confirmed, cancelled)
- Link a customer's earlier leads and quotations to their account when the phone or email matches (staff confirm the match)
- Staff booking-request endpoints

**Endpoints**

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/me/quotes` | customer | Own quotations |
| GET | `/me/quotes/:id` | customer | One own quotation |
| GET | `/me/itineraries` | customer | Day-by-day plan for own confirmed trips |
| GET | `/me/payments` | customer | Own payment history |
| GET | `/me/payments/:id/receipt` | customer | Download own receipt PDF |
| POST | `/me/booking-requests` | customer | Create a request (trip, hotel or vehicle) |
| GET | `/me/booking-requests` | customer | List own requests |
| PATCH | `/me/booking-requests/:id/cancel` | customer | Cancel while pending |
| GET | `/admin/booking-requests` | staff | List all |
| PATCH | `/admin/booking-requests/:id` | sales, operations, super_admin | Confirm, cancel, link to quotation |

**Business rules**
- Every `/me/*` query is filtered by the logged-in user's id. Never accept a `userId` from the client.
- A customer may only cancel their own `pending` requests.
- A booking request must reference exactly one of trip, hotel or vehicle.

**Acceptance criteria**
- With two test customers, neither can read the other's data (try changing ids in URLs)
- Staff see a new booking request immediately
