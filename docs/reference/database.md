<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 6. Database in plain English

Think of each table as a spreadsheet. Each row has a unique `id`. Columns named `xxx_id` point to a row in another table. Every table also has `created_at` and `updated_at`; most have `deleted_at` (soft delete).

### 6.1 People and access

| Table | What it stores | Key columns |
|---|---|---|
| `user` | Everyone who can log in (managed with Better Auth) | name, email, phone, role, is_active |
| `account` / `session` | Login method and session data (created by Better Auth) | provider (email, google, facebook) |
| `staff_invite` | Pending invitations for staff | email, role, token, expires_at |

### 6.2 Content (what the company sells)

| Table | What it stores | Key columns |
|---|---|---|
| `destination` | A place (Hunza, Swat, Murree...) | name, slug, region, description, best_season, travel_tips, latitude, longitude, is_published |
| `destination_image` | Photos of a destination | destination_id, url, sort_order |
| `attraction` | Things to see in a destination | destination_id, name, description, image_url |
| `trip` | A sellable package | title, slug, category, type (scheduled/flexible/both), duration_days, base_price, description, is_published |
| `trip_destination` | Links trips to destinations (many-to-many) | trip_id, destination_id |
| `trip_day` | One day of the itinerary | trip_id, day_number, title, details |
| `trip_inclusion` | Inclusion or exclusion lines | trip_id, text, kind (included/excluded) |
| `trip_image` | Photos of a trip | trip_id, url, sort_order |
| `departure` | A scheduled date for a trip | trip_id, start_date, seats_total, seats_taken, price_override, status |

`category` values: `family`, `honeymoon`, `school`, `college`, `university`, `corporate`, `other`. This single field answers "is it a family trip, college or corporate?".

### 6.3 Vendors, hotels, vehicles and rates

| Table | What it stores | Key columns |
|---|---|---|
| `vendor` | Outside hotels and transporters (address book only) | name, type, contact_person, phone, city, notes |
| `hotel` | A hotel we can offer | name, destination_id, vendor_id, address, star_rating, amenities, is_published, is_price_public |
| `hotel_room_type` | Room types of a hotel | hotel_id, name (Deluxe, Family...), capacity |
| `hotel_rate` | Price per room per night | room_type_id, price_per_night, valid_from (nullable), valid_to (nullable), season_label (nullable) |
| `vehicle` | A vehicle type we can book | name, type (car, van, coaster, bus), capacity, vendor_id, is_published, is_price_public |
| `vehicle_rate` | Price per day | vehicle_id, price_per_day, valid_from (nullable), valid_to (nullable), season_label (nullable) |

Seasonal pricing later: add another row with dates and a season label. Today you keep one row with empty dates, meaning "always valid".

### 6.4 Leads, quotations, bookings

| Table | What it stores | Key columns |
|---|---|---|
| `lead` | An enquiry | name, phone, email, city, destination_text, days, adults, children, category, source (website, whatsapp, call, walk_in, facebook, instagram), status, assigned_to_id, user_id (nullable), notes |
| `lead_note` | Timeline notes on a lead | lead_id, author_id, text |
| `quotation` | A priced offer | number (QT-2026-0001), lead_id, user_id (nullable), status, valid_until, subtotal, discount, total, share_token, is_auto_generated, notes |
| `quotation_item` | One line of a quotation | quotation_id, kind (hotel, vehicle, trip, extra), description, quantity, unit_price, line_total, plus references to the source hotel/rate or vehicle/rate |
| `booking_request` | A customer asking to book | user_id, trip_id / hotel_id / vehicle_id (one of them), dates, people, notes, status, quotation_id (nullable) |

Statuses:
- Lead: `new`, `contacted`, `quoted`, `negotiating`, `won`, `lost`
- Quotation: `draft`, `sent`, `accepted`, `rejected`, `expired`
- Booking request: `pending`, `confirmed`, `cancelled`

### 6.5 Running trips and money

| Table | What it stores | Key columns |
|---|---|---|
| `trip_run` | A trip that is actually happening | title, start_date, end_date, status (planned, ongoing, completed, cancelled), customer_name, people_count, trip_id (nullable), departure_id (nullable), quotation_id (nullable), user_id (nullable) |
| `expense` | One spending | trip_run_id, amount, category, payment_method (cash, transaction), spent_at, note, receipt_url (nullable), added_by_id |
| `expense_category` | Allowed categories (editable list) | name, is_active |
| `payment` | Money received from a customer (offline) | trip_run_id (or quotation_id), amount, method (cash, bank_transfer, mobile_wallet, cheque, other), paid_at, reference, note, received_by_id, receipt_number |
| `audit_log` | Who changed what and when | actor_id, entity, entity_id, action, before/after (JSON) |

Default expense categories: accommodation, fuel, meals, toll, parking, entry_tickets, activities, vehicle_rent, tips, miscellaneous.

### 6.6 How the tables link (simplified)

```
lead --< quotation --< quotation_item
  |           |
  |           +--> trip_run --< expense
  |                    |
user --< booking_request         +--< payment
trip --< trip_day, trip_inclusion, departure
destination --< attraction, hotel --< hotel_room_type --< hotel_rate
vehicle --< vehicle_rate
vendor --< hotel, vehicle
```

The links between lead, quotation, booking and trip_run are **optional** (nullable) on purpose. Today each module works on its own. Later you connect them without changing the tables.
