# M1 web mockup alignment notes

Date: November 8th, 2026
Context: API M1 verification against web mockups before Prompt A for M1-06.

## Questions and owner answers

1. **Should public hotels and vehicles include `images[]` (not only `coverImageUrl`)?**
   - Answer: **Yes**.
   - Decision: Keep `coverImageUrl` for simple card usage and add `images[]` for carousels/galleries.

2. **For hotel quote requests, should room type stay required?**
   - Answer: **Make room type optional**.
   - Decision: `roomTypeId` remains accepted by the API but is optional in website flows.
   - Update (owner, November 9th, 2026): hotel cards also return their room types, so the website keeps its room type select with "Let us choose"; built in `M1-08-public-listing-and-quote-parity`.

3. **Destination detail hotels section: how should it align with mockups?**
   - Answer: **Align with the mockup**.
   - Decision: The destination page should support the same rich hotel card behavior (carousel-ready data, quote CTA parity).

4. **Mockup URL/filter values vs API enums (for example `friends` vs `friends_and_solo`): best approach?**
   - Answer: **Go with recommendation**.
   - Decision: API enum values are canonical; web keeps a compatibility mapping for old/mockup shorthand values.
   - Update (November 9th, 2026, spec M0-09): no mapping is needed, because the mockup values were never live; the website uses the API values only.

5. **Departure prefill uses date in URL but submit needs `departureId`: what should we do?**
   - Answer: **Go with suggestion**.
   - Decision:
     - Read `trip` + `departure` (date) from URL.
     - Resolve to `departureId` from trip departures.
     - If matched, send `departureId`.
     - If not matched, submit without `departureId` and use `travelStartDate` fallback with a friendly hint.

## Open questions

- None at this point.

## Follow-up reminder

- Some decisions above imply API response-contract updates (not only seed data), so reflect them explicitly in the next relevant API spec slice before implementation.
- Done November 9th, 2026: they are recorded in spec `M0-09-requirements-alignment-with-web` and the M1 milestone, and scheduled as `M1-08-public-listing-and-quote-parity`.
