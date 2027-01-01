# M5-07 Reviews (customer): notes

Owner answers, December 3rd, 2026. All eight M5 specs were drafted together because the client asked for delivery; the owner chose the build order 06, 01, 04, 05, 07, 08, 02 (03 last).

## Q1 Rejected reviews

Options: A the customer can edit a rejected review, which sends it back to `pending`, or delete it; B rejection is final and they cannot review that trip again.
Owner: "keep suggestions" (A). With one review per trip, B would block a customer for good over a fixable problem (for example a phone number in the text). AC-5 to AC-7 were updated to match before the build.

## Q2 "Travelled with us" badge

Options: A `travelledWithUs` is always `false` now; M6 adds `trip_run_id` and sets it; B badge when the customer has an accepted quotation for that trip whose travel date has passed.
Owner: "keep suggestions" (A). The requirements tie the badge to a completed trip run; a guess from quotations could show it to someone who never travelled.

## Approval

The owner replied "keep suggestions" to the list of recommended answers for all M5 slices, which approved the specs the same day.

## Other notes

- Milestone open questions kept as assumed: customers only (no guest reviews); any customer may review; photos and staff replies later.
