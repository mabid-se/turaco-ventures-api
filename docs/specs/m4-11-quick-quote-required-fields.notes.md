# M4-11 Quick quote required fields: notes

Drafted December 7th, 2026; owner answers the same day. Built together with `M4-10-drop-quotation-level` on branch `M4-10-11-QuotationLevel-QuickQuoteFields`.

## Background

- Web `M4-09-m4-mockups` Q10 (December 6th, 2026): the website quote request requires city and preferred contact (WhatsApp or call); email stays optional.

## Owner answers (December 7th, 2026)

- Q1 Does every request type need a city (a guest asking only for a car or a hotel too)? Options: A all three types (trip, hotel, transport); B trip requests only. Owner: "a".
- Q3 The live website between the two releases: if the API goes first, quote requests without the new fields get `400`. Options: A merge the API, then web `M4-07-quick-quote-review` right after (a few minutes); B require the fields only after the web is live (an extra API change). Owner: "a".
