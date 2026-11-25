<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 6. Database in plain English

Think of each table as a spreadsheet. Each row has a unique `id`. Columns named `xxx_id` point to a row in another table. Every table also has `created_at` and `updated_at`; most have `deleted_at` (soft delete).

### 6.1 People and access

| Table                 | What it stores                                         | Key columns                                                                     |
| --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `user`                | Everyone who can log in (managed with Better Auth)     | name, email, phone, role, is_active (Better Auth runs in this API, decision 26) |
| `account` / `session` | Login method and session data (created by Better Auth) | provider (email, google, facebook)                                              |
| `staff_invite`        | Pending invitations for staff                          | email, role, token, expires_at                                                  |

### 6.2 Content (what the company sells)

| Table               | What it stores                             | Key columns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `destination`       | A place (Hunza, Swat, Murree...)           | name, slug, region (gilgit_baltistan, khyber_pakhtunkhwa, azad_kashmir, punjab), summary (short text for cards), description, season_months (twelve values from January: best, possible, closed), best_season (derived from the best months), travel_tips (list of lines), latitude, longitude, sort_order, is_featured, is_published                                                                                                                                                            |
| `destination_image` | Photos of a destination                    | destination_id, url, sort_order, caption (nullable)                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `attraction`        | Things to see in a destination             | destination_id, name, description, image_url, sort_order                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `trip`              | A sellable package                         | title, slug, categories (one or more), type (scheduled/flexible/both), duration_days, departure_cities (one or more pickup cities in order, for example Lahore then Islamabad; the first is the main one, M3-05), schedule_label (nullable, for example "Every Thursday"), highlights (list of short lines), best_season (nullable, for example "May–Sep"), card_note (nullable, for example "Custom groups of 10 or more"), base_price, is_price_public, description, is_featured, is_published |
| `trip_destination`  | Links trips to destinations (many-to-many) | trip_id, destination_id                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `trip_day`          | One day of the itinerary                   | trip_id, day_number, title, details, meals (any of breakfast, lunch, dinner), overnight_place (nullable), travel_time (nullable, for example "About 7 hours on the road"); its ordered stops are `trip_day_stop` rows                                                                                                                                                                                                                                                                            |
| `trip_inclusion`    | Inclusion or exclusion lines               | trip_id, text, kind (included/excluded)                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `trip_image`        | Photos of a trip                           | trip_id, url, sort_order, caption (nullable)                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `departure`         | A scheduled date for a trip                | trip_id, start_date, seats_total, seats_taken, price_override, status                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `trip_day_stop`     | A timed stop in one itinerary day          | trip_day_id, sort_order, time (`HH:mm`, Pakistan local time), label (for example "Pickup in Islamabad")                                                                                                                                                                                                                                                                                                                                                                                          |

Trip categories (owner, October 24th, 2026): `students` (school, college and university), `families`, `honeymoon`, `friends_and_solo`, `corporate`, `visitors_from_abroad` (overseas Pakistanis and international guests) and `custom`. A trip has one or more of them in `categories` (the weekly Naran trip suits friends, families and visitors from abroad); `custom` is for leads only, never for a listed trip. A lead has one optional `category`. The `/public/trips` category filter returns the trips whose list contains the value.

### 6.3 Vendors, hotels, vehicles and rates

| Table             | What it stores                                      | Key columns                                                                                                                                                                                                                      |
| ----------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor`          | Outside hotels and transporters (address book only) | name, type, contact_person, phone, city, notes                                                                                                                                                                                   |
| `hotel`           | A hotel we can offer                                | name, destination_id, vendor_id, address, star_rating, amenities, is_published, is_price_public                                                                                                                                  |
| `hotel_image`     | Photos of a hotel                                   | hotel_id, url, sort_order, caption (nullable)                                                                                                                                                                                    |
| `hotel_room_type` | Room types of a hotel                               | hotel_id, name (Deluxe, Family...), capacity                                                                                                                                                                                     |
| `hotel_rate`      | Price per room per night                            | room_type_id, price_per_night (customer sell price), cost_price (nullable; vendor cost, `super_admin` only), valid_from (nullable), valid_to (nullable), season_label (nullable)                                                 |
| `vehicle`         | A vehicle type we can book                          | name, type (car, van, jeep, coaster, bus; `van` is a Hiace, `jeep` is a 4x4 such as a Prado), capacity, description, features (list, for example "Driver included", "Air-conditioned"), vendor_id, is_published, is_price_public |
| `vehicle_image`   | Photos of a vehicle                                 | vehicle_id, url, sort_order, caption (nullable)                                                                                                                                                                                  |
| `vehicle_rate`    | Price per day                                       | vehicle_id, price_per_day (customer sell price), cost_price (nullable; vendor cost, `super_admin` only), valid_from (nullable), valid_to (nullable), season_label (nullable)                                                     |

Seasonal pricing later: add another row with dates and a season label. Today you keep one row with empty dates, meaning "always valid".

Hotel rows ship in M1 without `vendor_id`: the column arrives in M3 together with the `vendor` table. A hotel's own `slug` (for a future public hotel page) is also decided then.

### 6.4 Leads, quotations, bookings

| Table             | What it stores                                          | Key columns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lead`            | An enquiry                                              | name, phone (E.164), preferred_contact (whatsapp, call), email, city, request_type (trip, hotel, transport, general), trip_id (nullable), departure_id (nullable), destination_id (nullable), destination_text, start_city (nullable; where a trip starts or a transport pickup), travel_start_date (nullable), travel_end_date (nullable), days, adults, children, category (nullable), source (website, whatsapp, call, walk_in, facebook, instagram), status, assigned_to_id, user_id (nullable), notes, submission_key (nullable, unique) |
| `lead_item`       | A hotel or vehicle the visitor chose in a quote request | lead_id, kind (hotel, vehicle), hotel_id, room_type_id and rooms, or vehicle_id and vehicles (room type, rooms and vehicles may be empty on a trip request; staff choose them)                                                                                                                                                                                                                                                                                                                                                                |
| `lead_note`       | Timeline notes on a lead                                | lead_id, author_id (empty for system notes), text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `quotation`       | A priced offer                                          | number (QT-2026-0001), lead_id, user_id (nullable), type (trip, hotel, transport, custom), level (quick, detailed), status, valid_until, subtotal, discount, total, share_token, notes                                                                                                                                                                                                                                                                                                                                                        |
| `quotation_item`  | One line of a quotation                                 | quotation_id, kind (hotel, vehicle, trip, extra), description, quantity, unit_price, line_total, plus references to the source hotel/rate or vehicle/rate                                                                                                                                                                                                                                                                                                                                                                                     |
| `booking_request` | A customer asking to book                               | user_id, trip_id / hotel_id / vehicle_id (one of them), travel_start_date, travel_end_date (nullable), people, notes, status, quotation_id (nullable)                                                                                                                                                                                                                                                                                                                                                                                         |
| `review`          | A customer's review of a trip or of Turaco Ventures     | user_id, trip_id (nullable), trip_run_id (nullable; set when the customer travelled on that run), rating (1 to 5), text, travel_month (nullable), status, rejection_reason (nullable), is_featured, moderated_by_id (nullable), published_at (nullable)                                                                                                                                                                                                                                                                                       |

Statuses:

- Lead: `new`, `in_discussion`, `quoted`, `postponed`, `confirmed`, `no_response`, `not_interested`, `cancelled`, `invalid` (`new` to `postponed` count as open for the duplicate check on website quote requests; indexes `lead (phone, status)`, `lead (status)`, `lead (created_at)`, `lead (assigned_to_id)`, `lead (user_id)`)
- Lead preferred contact: `whatsapp` (default), `call`
- Lead request type: `trip`, `hotel`, `transport` (quote requests) and `general` (contact form and other enquiries)
- Quotation type: `trip`, `hotel`, `transport`, `custom` (copied from the lead where possible; staff can change it)
- Quotation level: `quick` (a fast first quote created by a team member from a lead) or `detailed` (expanded or fully custom by a team member)

Quote types (owner, November 7th, 2026): there are four kinds of quote.

1. **Trip quote.** Listed trip with optional departure and travellers.
2. **Hotel quote.** Rooms in one or more hotels for given dates (room type x rooms x nights).
3. **Transport quote.** One or more vehicles for given dates (vehicles x days).
4. **Custom quote.** The customer asks for a package not fully covered by listed items; staff build lines from the lead conversation.

A lead can have several quotations (for example a quick first quote, then a detailed revision); staff send the one they want and the others stay as history.

- Quotation: `draft`, `sent`, `accepted`, `rejected`, `expired`
- Booking request: `pending`, `confirmed`, `cancelled`
- Review: `pending`, `published`, `rejected`

### 6.5 Running trips and money

| Table              | What it stores                           | Key columns                                                                                                                                                                                         |
| ------------------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trip_run`         | A trip that is actually happening        | title, start_date, end_date, status (planned, ongoing, completed, cancelled), customer_name, people_count, trip_id (nullable), departure_id (nullable), quotation_id (nullable), user_id (nullable) |
| `expense`          | One spending                             | trip_run_id, amount, category, payment_method (cash, transaction), spent_at, note, receipt_url (nullable), added_by_id                                                                              |
| `expense_category` | Allowed categories (editable list)       | name, is_active                                                                                                                                                                                     |
| `payment`          | Money received from a customer (offline) | trip_run_id (or quotation_id), amount, method (cash, bank_transfer, mobile_wallet, cheque, other), paid_at, reference, note, received_by_id, receipt_number                                         |
| `audit_log`        | Who changed what and when                | actor_id, entity, entity_id, action, before/after (JSON)                                                                                                                                            |

Default expense categories: accommodation, fuel, meals, toll, parking, entry_tickets, activities, vehicle_rent, tips, miscellaneous.

### 6.6 How the tables link (simplified)

```
lead --< quotation --< quotation_item
  |           |
  |           +--> trip_run --< expense
  |                    |
user --< booking_request         +--< payment
trip --< trip_day, trip_inclusion, trip_image, departure
destination --< destination_image, attraction, hotel --< hotel_image, hotel_room_type --< hotel_rate
vehicle --< vehicle_image, vehicle_rate
vendor --< hotel, vehicle
lead --< lead_item (chosen hotels and vehicles), lead_note
user --< review (optional trip and trip_run)
```

The links between lead, quotation, booking and trip_run are **optional** (nullable) on purpose. Today each module works on its own. Later you connect them without changing the tables.

Built (decision 32, `M2-10-admin-role-and-lead-visibility`, November 18th, 2026): the `user_role` enum has `admin`, added by migration `20261117194941_m2_10_admin_role` (`ALTER TYPE ... ADD VALUE`, no data change). Values: `customer`, `super_admin`, `admin`, `sales`, `operations`, `accounts`.
