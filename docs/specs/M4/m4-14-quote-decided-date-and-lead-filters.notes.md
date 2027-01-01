# M4-14 notes

Research trail and owner Q&A for `M4-14-quote-decided-date-and-lead-filters.spec.md`.

## Why this slice (December 9th, 2026)

Drafting web `M4-06-public-quote-page` and `M4-08-dashboard-insights` found two gaps:

- Web M4-06 Q1: the approved mockup `m4-05` says "You accepted this quotation on November 17th, 2026", but the public
  quote has no such date. Owner: "can we add in api alongside?" (B).
- Web M4-08 Q1: the leads list has no trip filter, so a "By trip" bar cannot open exactly its leads (this repo's M4-08
  AC-9 skipped trips). Owner: "shouldn't we add filters in api" (C).
- Owner: "can we do both the date and filter in api alongside?": one API slice, built before the two web slices.

## Findings

- `quotation.decided_at` is set when a quotation is marked accepted or rejected (M4-04, `quotation-status.service.ts`),
  so no migration is needed. Quotations decided before M4-04 existed have none; they answer `null`.
- `lead.trip_id` is nullable. The assignee filter already handles a nullable column with `none` and `exclude`
  (`lead-filters.ts`); the trip filter copies that rule.
- The existing `city` filter is "contains" (the inbox's "Customer's city" box), so "Lahore" also finds "Lahore Cantt",
  while insights groups cities by trimmed, any-case equality. "filters" (plural) in the owner's answer is read as both
  a trip and an exact city filter, so city bars and "Other cities" match too. `city` itself stays unchanged.
- The `other` rows are reachable with `exclude`: the top 10 trip ids (plus `none` when "No trip chosen" is in the top
  10), or the top 10 cities.
- `decidedOn` covers rejected too, though the web shows no date on "Declined" today; it costs nothing and keeps the
  answer symmetric.
