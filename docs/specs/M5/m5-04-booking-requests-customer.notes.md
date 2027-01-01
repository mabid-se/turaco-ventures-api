# M5-04 Booking requests (customer): notes

Owner answers, December 3rd, 2026. All eight M5 specs were drafted together because the client asked for delivery; the owner chose the build order 06, 01, 04, 05, 07, 08, 02 (03 last).

## Questions

None for this slice.

## Approval

The owner replied "keep suggestions" to the list of recommended answers for all M5 slices, which approved the specs the same day.

## Other notes

- No open questions; the milestone rules (one of trip, hotel or vehicle; cancel only while pending) were enough.
- Chosen without a question, stated in the spec: no second pending request for the same item and start date (`409`), and at most 10 requests per customer in 24 hours (`429`).
- The `updated_by_id` column for M5-05 went into this slice's migration, because both slices were built together.
- Learnt while building: hotels and vehicles have no slug, so `item.slug` is `null` for them.
