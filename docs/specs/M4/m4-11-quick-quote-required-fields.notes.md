# M4-11 Quick quote required fields: notes

Drafted December 7th, 2026; owner answers the same day. Built together with `M4-10-drop-quotation-level` on branch `M4-10-11-QuotationLevel-QuickQuoteFields`.

## Background

- Web `M4-09-m4-mockups` Q10 (December 6th, 2026): the website quote request requires city and preferred contact (WhatsApp or call); email stays optional.

## Owner answers (December 7th, 2026)

- Q1 Does every request type need a city (a guest asking only for a car or a hotel too)? Options: A all three types (trip, hotel, transport); B trip requests only. Owner: "a".
- Q3 The live website between the two releases: if the API goes first, quote requests without the new fields get `400`. Options: A merge the API, then web `M4-07-quick-quote-review` right after (a few minutes); B require the fields only after the web is live (an extra API change). Owner: "a".

## After the build (December 7th, 2026)

- Drafting web `M4-07` showed that the short `m4-07` form also leaves out what the per-type rules in
  `public-leads.logic.ts` require: a trip or destination, days, a hotel or destination, rooms, a vehicle and its count.
  This slice covered only Q10 (city and contact). Owner, web M4-07 Q1 A: a new slice, `M4-13-quick-quote-rules`.
- So Q3 A's "web right after" no longer holds: web M4-07 waits for M4-13, and the live forms that skip `city` get `400`
  in between (the web may ship a small fix to its current forms first).
