<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 10. How a quotation total is calculated

This is the most important rule in the system, so here it is step by step.

**Inputs for each line**

- Trip line: trip, optional departure, number of travellers
- Hotel line: hotel, room type, number of rooms, number of nights
- Vehicle line: vehicle, number of days (and optionally number of vehicles)
- Extra line: description, quantity, unit price (entered by staff)

**Steps**

1. For every hotel or vehicle line, the server looks up the rate valid on the travel start date, or on the quotation date when there is no travel date (a rate with no dates is always valid; a rate with dates is used only if the date falls inside the range). For a trip line the unit price is the departure's `price_override`, else the trip's `base_price`.
2. `line_total = quantity x unit_price` where for trips `quantity = travellers` (adults plus children; staff can set a different child price in a detailed quote), for hotels `quantity = rooms x nights`, for vehicles `quantity = vehicles x days`.
3. `subtotal = sum of all line_total`.
4. `total = subtotal - discount` (discount is a whole-rupee amount; it cannot exceed the subtotal).
5. Save every line with its own copy of the name and unit price. This is the snapshot.

**Worked example**

- Hotel: 3 rooms x 4 nights x PKR 8,000 = PKR 96,000
- Coaster: 1 vehicle x 5 days x PKR 30,000 = PKR 150,000
- Extra (guide): 1 x PKR 10,000 = PKR 10,000
- Subtotal = PKR 256,000. Discount PKR 6,000. **Total = PKR 250,000.**

**Rules**

- Staff may override a unit price on a quote line; the override applies to that quotation only.
- Money is whole rupees. If you ever add percentage rules (for example service charge), round to the nearest rupee at the line level.
- Never trust a total sent from the browser.
