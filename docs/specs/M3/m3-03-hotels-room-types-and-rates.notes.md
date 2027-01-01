# M3-03 notes: hotels, room types and rates

## Owner decisions (November 23rd, 2026, in chat)

Owner's words: "q2. keep suggestion q3 q4. keep suggestions".

- **Q2 A, vendor type.** Only vendors with the `hotel` type can be linked to a hotel. This stops a wrong link (for example "Ali Transport"), which matters because M6 will use the link to know who to pay. The web dropdown can use `GET /admin/vendors?type=hotel` (M3-01). The type is checked only when the link is saved, so removing `hotel` from a vendor later keeps its existing links.
- **Q3 A, room type names.** The M1 unique index on `hotel_room_type (hotel_id, name)` also counts archived rows, so an archived name stays reserved. Option B (a hand-written partial unique index for active rows only) was rejected to keep the schema simple. If staff archive by mistake often, a later "restore" task or B fixes it. Quotations (M4) keep a snapshot of the name, so reuse would not have confused history either way.
- **Q4 A, card price in a season.** With an always-valid rate (PKR 12,000) and a dated "Summer peak" rate (PKR 18,000, June to August), the public card keeps the M1 rule and shows the lowest rate valid today, so "From PKR 12,000" in July. Option B ("a dated rate replaces the always-valid one on its days") is the same rule quotations need on the travel date, so it is decided in M4-02 and would then change the shared helper `src/common/listing/public-listing.logic.ts` for hotels and vehicles together.

## Q1 A, hotel slug (owner, November 23rd, 2026: "q1. keep suggestion")

No slug now. It is added together with a public hotel page if one is ever planned (an additive migration that fills slugs from the names). What the docs say:

- `docs/reference/database.md` and `requirements-full.md` section 6.3: "A hotel's own `slug` (for a future public hotel page) is also decided then [in M3]." That is the only mention.
- No milestone (M1 to M7) lists a public hotel page or a `GET /public/hotels/:slug` endpoint; the public hotel endpoint is the list only.
- Web mockup `docs/design/mockups/m1-06-hotels.html` (turaco-ventures): "there is no hotel detail page in M1. Every 'Get a quote' opens the quick-quote dialog with that hotel."
