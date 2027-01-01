# M4-13 Quick quote rules: notes

Drafted December 7th, 2026.

## Background

- Web `M4-07-quick-quote-review` Q1 A (owner, December 7th, 2026): the API lets website requests say "not sure" and
  leave out days, rooms and vehicle count. Rejected: B (the web invents 1 room, 1 vehicle and "Not sure yet", which
  staff could take for the guest's answer) and C (more fields than the approved mockup).
- Web spec: "A 'not sure' choice sends no trip, hotel or vehicle; days, rooms and vehicle count are left out."

## What the approved `m4-07` mockup sends

- Step 1: trip, hotel or transport, then "Which trip / hotel / vehicle", with "not sure" first.
- Step 2: trip: a departure or "Around when?" (required), no days field. Hotel: "Around when?" and Nights, both
  required, so check-in and check-out are always known. Transport: "Around when?" and Days, both required.
- No rooms field and no vehicle-count field.
- So the date rules can stay; only the "which item", trip days, rooms and vehicle-count rules must go.

## Findings while drafting

- Rules dropped live in `public-leads.logic.ts`: "Choose a trip or destination", "Add the number of days or both
  travel dates" (trip), "Choose a destination or a hotel", "At least one room is required" (both places), "Choose at
  least one vehicle", "At least one vehicle is required".
- `lead_item.rooms` and `lead_item.vehicles` are already nullable; no migration.
- Duplicate check: a not-sure trip or hotel already matches another not-sure one (no trip, no destination, same
  date). A transport request matches on `vehicleId in [...]`, which never matches an empty list, so AC-7 adds the
  "no vehicle" case.
- The thank-you `addOnNote` counts hotels and vehicles; a not-sure hotel or transport request would count zero and get
  the trip-only note. AC-8 limits it to trip requests.

## Owner answers (December 7th, 2026)

- Q1 (a trip request with no date): first reply "how can we add an arbitary value, adding today is not good approach";
  after it was explained that neither option fills in a date: "make the date optional then. record it in both api and
  web docs". So Q1 A: the API accepts a trip request with no date and saves the lead with an empty date. Rejected: B
  (`400` on `travelStartDate`). Recorded in web `M4-07-quick-quote-review` (spec and notes) the same day.
