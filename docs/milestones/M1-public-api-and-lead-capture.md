# M1 - Public API and lead capture (GO-LIVE #1)

| Field | Value |
|---|---|
| Repo | `turaco-api` |
| Previous milestone | M0 |
| Counterpart | `turaco-web` milestone M1 (this repo goes first: build the endpoint and export `openapi.json`) |
| Standards | `docs/STANDARDS.md` |
| Also read | `docs/reference/database.md`, `docs/reference/api-conventions.md`, `docs/reference/quotation-pricing.md` |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M1-01-public-destinations`
- `M1-02-public-trips`
- `M1-03-public-hotels-and-vehicles`: prices only when public
- `M1-04-quote-request-and-contact`: lead creation, Turnstile, honeypot, throttling
- `M1-05-auto-draft-quotation`: needs the pricing logic from M4-02 (or a minimal version)
- `M1-06-seed-starter-content`

---

**Goal:** Serve the public website and save quote requests.

**Features covered**
- Read-only public endpoints for destinations, trips, hotels, vehicles
- Contact form and quote request form saved as leads
- Optional auto-draft quotation when the visitor selected hotels/vehicles
- Spam protection (Turnstile token check, honeypot field, rate limit per IP)
- Seed script with starter content (until M3 admin panels exist)

**Endpoints**

| Method | Path | Purpose |
|---|---|---|
| GET | `/public/destinations` | List published destinations (search, region filter) |
| GET | `/public/destinations/:slug` | One destination with images, attractions, linked hotels |
| GET | `/public/trips` | List published trips (category, type filters) |
| GET | `/public/trips/:slug` | One trip with itinerary, inclusions, departures |
| GET | `/public/hotels` | List published hotels (prices only if `is_price_public`) |
| GET | `/public/vehicles` | List published vehicles (prices only if `is_price_public`) |
| POST | `/public/quote-requests` | Create a lead (+ optional draft quotation) |
| POST | `/public/contact` | Create a lead from the contact form |

**Business rules**
- Only rows with `is_published = true` and not archived are returned.
- A quote request needs: name, phone, destination, days, adults. Children, email, city, notes are optional. Reject children or adults below 0.
- The lead is created with `source = website` and `status = new`.
- If the request includes hotel/vehicle choices, create a `quotation` with `is_auto_generated = true` and `status = draft` using the price rules in section 10. The response never includes the price.
- If the visitor is logged in, link the lead to their `user_id`.
- Limit to a small number of submissions per IP per hour.

**Acceptance criteria**
- Public endpoints work without login and never return unpublished or archived data
- A quote request creates exactly one lead (and one draft quotation when services were selected)
- Bots without a valid Turnstile token get 400
