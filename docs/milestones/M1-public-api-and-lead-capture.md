# M1 - Public API and lead capture (GO-LIVE #1)

| Field              | Value                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| Repo               | `turaco-api`                                                                                             |
| Previous milestone | M0                                                                                                       |
| Counterpart        | `turaco-web` milestone M1 (this repo goes first: build the endpoint and export `openapi.json`)           |
| Standards          | `docs/STANDARDS.md`                                                                                      |
| Also read          | `docs/reference/database.md`, `docs/reference/api-conventions.md`, `docs/reference/quotation-pricing.md` |

> Section numbers below refer to `docs/requirements-full.md`; see `docs/milestones/README.md` for the matching files.
> Every task in this milestone starts with an approved spec (`docs/specs/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Suggested spec slices

Suggestions only; split or merge as the work shows. Each line becomes one spec.

- `M1-01-public-destinations`
- `M1-02-public-trips`
- `M1-03-public-hotels-and-vehicles`: prices only when public
- `M1-04-quote-request-and-contact`: lead creation, Turnstile, honeypot, throttling, duplicate check, submission key
- `M1-05-quote-request-response-and-add-ons-note`: keep quote requests lead-only and return add-on guidance when no hotel/vehicle is selected
- `M1-06-seed-starter-content`: fills the M1-07 card fields too
- `M1-07-public-card-fields-and-types` (added November 6th, 2026, from the web M1-01 review; build before M1-06): every field the website cards show comes from the list endpoints (trip `primaryDestination`, `bestSeason`, `nextDeparture`, `savings`, `cardNote`; destination `bestSeason`, `tripCount`), and the 11 public fields typed `object` in `openapi.json` get string or number types. Spec `docs/specs/M1-07-public-card-fields-and-types.spec.md` (implemented November 8th, 2026)
- `M1-08-public-listing-and-quote-parity` (added November 9th, 2026, spec `docs/specs/M0-09-requirements-alignment-with-web.spec.md`; build before the web's M1-03 to M1-06): hotel and vehicle `images[]` with captions, destination hotels with the full hotel card, public room types and an optional `roomTypeId` on hotel requests, captions on every public image, timed stops per trip day, destination `seasonMonths` with a derived `bestSeason`, `travelTips` as a list, attraction `sort_order`, `both` in the trip type filter and `sort=next_departure`
- `M1-09-hotel-request-by-destination` (added November 14th, 2026, from the web spec `M1-06-request-quote-form`, Decision Q1; build before the web's M1-06; implemented November 14th, 2026): a hotel quote request may name a destination (`destinationId`, or `destinationText` for a place that is not listed) instead of a hotel, for "Let us choose a hotel" and for destinations with no listed hotels (for example Fairy Meadows, whose page offers a hotel quote). Today `validateHotelRules` answers "Choose at least one hotel". The spec decides where the room count goes when no hotel is named (for example a top-level `rooms`, or a hotel item without `hotelId`), how the duplicate check (`409`) compares such a request (phone, hotel request, destination or its text, check-in date), and the error messages; a request that names a listed hotel keeps today's rules. Then export `openapi.json` for the web. No other quote field changes: the destination dropdown and the visitor's own place are already `destinationId` and `destinationText` (web M1-06 Decision Q2), and `startCity` is already free text for any city in Pakistan (Decision Q5)

**Status (checked December 14th, 2026):** every M1 spec is `implemented` and the acceptance criteria hold: the HTTP tests cover each one, and a real quote request was saved on the live site on November 25th, 2026 (M0-11 live check). The web built its M1 pages by November 15th, 2026. Later slices changed the quote request: `M4-11-quick-quote-required-fields` makes city and preferred contact required, `M4-13-quick-quote-rules` allows a "not sure" trip, hotel or vehicle with no days, rooms or vehicle count and shows the add-on note only on trip requests, and `M7-09-refused-requests-and-ip-blocks` records failed Turnstile checks and throttled requests. One owner item stays open in `docs/PROGRESS.md`: the Turnstile check on the live site.

---

**Goal:** Serve the public website and save quote requests.

**Features covered**

- Read-only public endpoints for destinations, trips, hotels, vehicles
- Contact form and quote request form saved as leads
- Quote requests stay lead-only; quotation creation is staff-driven in M4
- Spam protection (Turnstile token check, honeypot field, rate limit per IP)
- Seed script with starter content (until M3 admin panels exist)

**Endpoints**

| Method | Path                         | Purpose                                                                                                                    |
| ------ | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/public/destinations`       | List published destinations (search, region and featured filters)                                                          |
| GET    | `/public/destinations/:slug` | One destination with captioned images, ordered attractions, travel tips, season months and linked hotels (full hotel card) |
| GET    | `/public/trips`              | List published trips (category, type, destination and featured filters; `sort=next_departure`)                             |
| GET    | `/public/trips/:slug`        | One trip with captioned images, itinerary with timed stops, inclusions, departures                                         |
| GET    | `/public/hotels`             | List published hotels with images and room types (destination filter; prices only if `is_price_public`)                    |
| GET    | `/public/vehicles`           | List published vehicles with images (type filter; prices only if `is_price_public`)                                        |
| POST   | `/public/quote-requests`     | Create a lead from a customer quote request (trip, hotel or transport)                                                     |
| POST   | `/public/contact`            | Create a lead from the contact form                                                                                        |

**Business rules**

> These are the rules as built in M1. For quote requests, M4-11 and M4-13 changed the required fields and the "not sure" choices (see the status note above and those specs).

- Only rows with `is_published = true` and not archived are returned.
- Prices: a trip returns its base price and departure price overrides only when its `is_price_public` is true; a hotel returns its lowest current room rate and a vehicle its current day rate as the "From" price only when its `is_price_public` is true. Otherwise the price is `null` and the website shows "Price on request".
- Trip cards are complete from the list endpoint: `primaryDestination` (first published destination by destination `sort_order`, then name), `bestSeason`, `nextDeparture` (earliest future scheduled departure; its price is `null` when the trip price is hidden), `savings` (`defaultPrice - startingPrice` only when public and lower) and `cardNote`. Destination cards add `bestSeason` and `tripCount` (published, non-archived trips only).
- Public cards (owner, November 9th, 2026; built in M1-08): hotel and vehicle cards return `images[]` (url, sort order, caption) next to `coverImageUrl`; hotel cards also return `roomTypes` (id, name, capacity; archived ones hidden); the destination detail's `hotels` use the same hotel card as `GET /public/hotels`.
- Content fields (owner, November 9th, 2026; built in M1-08): every public image has an optional `caption` (the website's viewer label and alt text); trip days return ordered `stops` (`time` as `HH:mm` Pakistan local time, `label`); destinations return `seasonMonths` (twelve values from January: `best`, `possible` or `closed`) and `bestSeason` built from the best months (for example "May–Sep", `null` when no month is best); `travelTips` is a list of lines; attractions are ordered by `sort_order`, then name.
- Trip type filter: `scheduled` and `flexible` also return trips of type `both`. `sort=next_departure` lists trips with a future scheduled departure first (earliest first), then the rest by `sort_order` and title; without `sort` the order stays `sort_order`, then title.
- Enum values (trip categories, trip type, vehicle type, region, request type, preferred contact) are published in the OpenAPI document; the website uses these exact values in filters and links.
- "Featured" lists for the landing page use `is_featured` on destinations and trips, ordered by `sort_order` then name.
- Every quote request has a `request_type`: `trip` (default), `hotel` or `transport`. It needs name, phone and adults; children, email, city, preferred contact, category and notes are optional. Reject children or adults below 0.
- Trip request: a destination (`destination_id` from the published list, or free `destination_text`) or a `trip_id` (with an optional `departure_id`), and days or both travel dates. The travel start date is optional (the visitor may not have decided). It may also send `start_city` (where the group starts) and a chosen hotel or vehicle without a room type, number of rooms or number of vehicles; staff choose them.
- Hotel request: at least one chosen hotel (hotel and number of rooms; the room type is optional, owner, November 9th, 2026, because the website offers "Let us choose"), a check-in date (`travel_start_date`) and a check-out date (`travel_end_date`). A room type that is sent must belong to that hotel.
- Transport request: at least one chosen vehicle (vehicle, number of vehicles), a start date, and days or an end date. The pickup city is saved in `start_city`.
- Travel dates: the start date cannot be in the past (Asia/Karachi) and the end date cannot be before it. When both dates are sent, `days` is calculated from them (hotel requests count nights).
- Chosen hotels and vehicles are saved as `lead_item` rows; only published items are accepted. The contact form creates a lead with `request_type = general`.
- A contact message needs: name, phone. Email, city, preferred contact and the message (saved as `notes`) are optional.
- Preferred contact is `whatsapp` or `call`; when it is missing the lead gets `whatsapp`.
- The lead is created with `source = website` and `status = new`.
- Public quote requests do not create quotations in M1. The response stays lead-only and never includes price. If no hotels and no vehicles are selected, include a plain note that hotels and vehicles are optional add-ons.
- If the visitor is logged in, link the lead to their `user_id`.
- Limit to a small number of submissions per IP per hour.
- Phone is saved in one standard form (E.164, for example `+923001234567`), built from the country code and the number the form sends, so the same number always matches.
- Duplicate requests (owner, October 25th, 2026): refuse a quote request with 409 (standard error shape; on this endpoint 409 only means a duplicate) when an open website lead (`new`, `in_discussion`, `quoted` or `postponed`) has the same phone and request type and: for a trip, the same `trip_id` (or, without a trip, the same `destination_id`, else the same destination text ignoring case and extra spaces) and the same travel start date, or no start date on both; for a hotel, a chosen hotel in common and the same check-in date; for transport, a chosen vehicle in common and the same start date. Nothing new is saved (no lead, no quotation); the open lead gets a system `lead_note` "The customer sent the same request again on <date>". The message only repeats what the visitor sent and never returns details of the earlier lead. `confirmed`, `no_response`, `not_interested`, `cancelled` and `invalid` leads do not block; contact messages (`general`) and leads staff create are not checked. The check and the insert run in one transaction, locked per phone number, so two identical requests sent at the same moment create one lead.
- Retries: the form sends a `submission_key` (a UUID made once per form fill). A request with a key that is already saved returns the first response (201, the same lead) instead of a new lead or a 409.

**Acceptance criteria**

- Public endpoints work without login and never return unpublished or archived data
- A quote request creates exactly one lead and never exposes price
- A repeat of an open request (same phone, item and start date) gets 409 and creates nothing; a retry with the same submission key gets the first response
- List filters return only matching published items, and no price is returned when `is_price_public` is false
- Bots without a valid Turnstile token get 400
