# M1-06 seed starter content notes

Date: November 8th, 2026
Spec: `docs/specs/M1/M1-06-seed-starter-content.spec.md`

## Open questions and owner decisions

1. **Dataset size**
   - Decision: seed 5-10 starter records per public catalog set (destinations, trips, hotels, vehicles).
   - Reason: enough variety for end-to-end web pages and demos without making the seed heavy.

2. **Carousel depth (hotel/vehicle images)**
   - Decision: seed 3-6 images per published hotel and per published vehicle.
   - Reason: supports carousel UI states (cover + additional slides) instead of one-image cards.

3. **Content style**
   - Decision: use real demo-oriented Pakistan tourism content, not generic placeholders.
   - Reason: closer to real website copy and better for stakeholder demos.

4. **Image source policy**
   - Decision: temporary image URLs are acceptable in M1-06.
   - Reason: unblocks end-to-end seed now; final media can be swapped later without schema changes.

5. **Seed ownership boundary**
   - Decision: seed-owned rows only.
   - Reason: rerunning seed must be predictable and safe; it should never overwrite manual rows outside the seed-owned key set.
   - Implementation: every seed row gets a fixed UUID derived from its seed key (`seed-id.ts`). The seed inserts missing rows with `createMany({ skipDuplicates: true })` and never targets any other row. Reruns therefore add nothing, never duplicate content, and never overwrite manual or edited seed rows. This insert-only choice also keeps the seed fast over the remote Neon database (one statement per table instead of hundreds of upserts).

## Implementation notes

- The seed lives in `src/prisma/starter-content/` and is called from `src/prisma/seed.ts` after the existing system-setting seed.
- Dates are generated relative to the Pakistan calendar day (`Asia/Karachi`) so public "today" prices and `nextDeparture` stay valid without manual edits.
- Images use deterministic `https://picsum.photos/seed/...` URLs. Each published hotel and vehicle has 4 images (within the agreed 3-6 range); destinations and trips have 3 each.
- The published demo set is 7 destinations, 7 trips, 7 hotels and 7 vehicles, plus one unpublished destination, one unpublished trip and one hotel under that unpublished destination. The hidden hotel proves the public hotel list keeps unpublished-destination hotels out of view.
- Verification: focused 8 unit + 9 e2e tests; full suite 159 unit + 134 e2e; lint, format, typecheck and `openapi:check` clean.

## Lock summary

- These five decisions are locked for M1-06 implementation.
- Any change later should update both this notes file and the spec in the same commit.
