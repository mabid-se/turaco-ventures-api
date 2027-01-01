# M3-05 Trips CRUD: notes

## Decisions (owner, November 26th, 2026)

- Q1 Departure cities. Question: the Naran trip leaves Lahore and picks up clients in Islamabad, but `trip.start_city` holds one city (open item from November 13th, 2026). Should the list come in M3-05 or a later slice? Owner: "always select multiple cities, why need to create m3-05b slice?" So the list is built here.
  - Why a separate slice was suggested at first: the change reaches past the new trips module (schema, public trip DTOs, seed), and AGENTS.md asks to stay inside the named module. Naming those files in this spec covers it.
  - Public compatibility: the web still reads `startCity` (web spec `M1-04-trips-list-and-detail`), so the public DTOs keep `startCity` as the first city and add `departureCities`. Remove `startCity` in a later slice once the web uses the list.
  - The lead keeps its own free-text `start_city`; the web quote form can offer the trip's cities as choices.
- Q2 Destinations. A trip links 1 to 10 destinations so it always appears on a destination page. Owner: "keep suggestion".
