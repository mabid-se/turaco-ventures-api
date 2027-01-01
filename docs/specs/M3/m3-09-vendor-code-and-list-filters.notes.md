# M3-09 notes

## Where the slice comes from

- Web `M3-08-m3-mockups` round 1 (December 1st, 2026): Q6 A (several values in the vendor Type and City filters) and the owner's "for vendor code can we use it like \"TVN-001\"".
- Rounds 2 and 3 (December 1st and 2nd, 2026): the destination, hotel, vehicle and trip lists' chips also take several values with Include and Exclude (owner's list rule of November 26th, 2026).

## Status chip values in the mockup (`m3-07-content-list.html`)

- Destinations and trips: Published, Draft, Featured.
- Hotels and vehicles: Published, Draft, Price shown, Price hidden (`is_price_public`).
- Archived is a separate view in every list, so it stays `archived=true`.

## Vendor city today

- `city` is free text on the vendor (no fixed list) and the filter matches any part of the name. The mockup's City chips list fixed names (Chitral, Gilgit, Hunza, Skardu and so on), which is why Q1 asks where the chip list comes from.

## Owner answers (December 3rd, 2026)

- Q2 and Q3: "keep suggestion" (Q2 A, Q3 B), after a plain explanation with the Hunza, Naran, Skardu and Swat example.
- Q1: the owner asked whether C filters any city at all (yes, by typed text). Then: "i recomend c if a user inserted wrong spellings for skardu like skrdo then a won't work". Q1 C. Note given: a full "Skardu" does not find "Skrdo" either; a part such as `sk` finds both.
