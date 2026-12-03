# M5-06 Link earlier leads to a customer account: notes

Owner answers, December 3rd, 2026. All eight M5 specs were drafted together because the client asked for delivery; the owner chose the build order 06, 01, 04, 05, 07, 08, 02 (03 last).

## Questions

None for this slice.

## Approval

The owner replied "keep suggestions" to the list of recommended answers for all M5 slices, which approved the specs the same day.

## Other notes

- No open questions; the milestone rule (staff confirm the match) was enough.
- Added without a question: the requirements' M1 rule "If the visitor is logged in, link the lead to their user_id" was never built; it lives here (AC-8) because it uses the same link. Stated in the spec's Assumptions and approved with it.
- Chosen without a question, stated in the spec: no unlinking route; linking to the same account again changes nothing; another account is `409`; a non-matching account is `422`.
