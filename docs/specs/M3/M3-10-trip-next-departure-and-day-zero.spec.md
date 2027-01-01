# M3-10 Trip next departure and Day 0

Status: implemented
Repo: api
Related spec: API `M3-05-trips-crud` (the list), `M3-06-itinerary-inclusions-departures` (the days), `M5-02` (customer itinerary dates); web `M3-06-trips-panel` Q1 A and `M3-07-itinerary-inclusions-departures` Q1 A (both wait for it), web `M1-04` (shows Day 0)
Drafted: December 5th, 2026
Approved: December 5th, 2026 (owner)
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Each row of the admin trips list shows the trip's next departure date. Staff can mark an itinerary as "starts the night before", so it begins at Day 0 (the Naran bus leaves Lahore on Thursday night; Friday is Day 1).

## Non-goals

- No new public field: the public trip page already shows a day numbered 0 (web M1-04).
- No change to the public card's `nextDeparture`, to departures, or to how `durationDays` is counted.
- No seats or price in the list row; the trip detail already has the departures.
- Starter (seed) trips keep starting at Day 1.

## Acceptance criteria

- AC-1 Given a trip with scheduled departures on May 6th and June 3rd, 2027 (today earlier), when staff list trips, then its row has `nextDepartureDate: "2027-05-06"`.
- AC-2 Given a trip whose only upcoming departures are cancelled or archived, or a flexible trip with none, then `nextDepartureDate` is `null`.
- AC-3 Given a departure dated today (Pakistan calendar day), then it still counts as the next departure.
- AC-4 Given a 3-day trip, when staff replace its days with 4 days and `startsNightBefore: true`, then they are saved as Day 0 to Day 3 and the answer has `startsNightBefore: true`.
- AC-5 Given `startsNightBefore: true` with 3 days for a 3-day trip, then `400` with the message in Error behavior and nothing changes.
- AC-6 Given `startsNightBefore` left out or `false`, then the day count rule and numbering from Day 1 stay as today (M3-06 AC-3).
- AC-7 Given a trip saved with Day 0, when staff read it or anyone reads the public trip, then the days come in order from `dayNumber: 0`; the admin detail has `startsNightBefore: true`.
- AC-8 Given a customer's accepted quotation for that trip starting October 29th, 2026, when they open `/me/itineraries`, then Day 0 is October 29th, Day 1 October 30th, and the end date November 1st, 2026.
- AC-9 Given a 30-day trip, then 31 days with Day 0 are accepted.

## Affected modules

- `src/trips`: list row, days request and answer, trip detail, the itinerary rule in `trip-content.logic.ts`.
- `src/itineraries`: day dates in `itinerary-dates.logic.ts`.
- `openapi.json`: three changed shapes. No migration.

## API contract

| Method and path                                 | Request                                                      | Responses                                                       |
| ----------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- |
| `GET /admin/trips` (`listAdminTrips`)           | unchanged                                                    | 200; each row adds `nextDepartureDate` (`YYYY-MM-DD` or `null`) |
| `PUT /admin/trips/:id/days` (`replaceTripDays`) | adds optional `startsNightBefore` (boolean, default `false`) | 200 days answer adds `startsNightBefore`; 400; 404              |
| `GET /admin/trips/:id` (`getAdminTrip`)         | unchanged                                                    | 200; adds `startsNightBefore`                                   |
| `GET /me/itineraries` and `/:id`                | unchanged                                                    | 200; day dates as AC-8                                          |

## Data and transaction behavior

- No new column. A trip starts the night before when its first saved day is numbered 0; `startsNightBefore` is read from that.
- An empty days list clears the itinerary, so `startsNightBefore` reads `false`.
- Replacing days keeps its current transaction (old days out, new days in, all or nothing).
- Next departure: earliest `scheduled`, not archived departure dated on or after today in Pakistan. Same rule as the public card (M1-07), without price.

## Authorization behavior

- Unchanged. List and detail: every staff role. Replace days: `operations` and `super_admin` (`content:*`); `sales`, `admin` and `accounts` get `403`, customers `403`, guests `401`.
- `/me/itineraries` stays limited to the signed-in customer's own quotations.

## Error behavior

| Case                                      | Status | Message (field `days`)                                                             |
| ----------------------------------------- | ------ | ---------------------------------------------------------------------------------- |
| Day 0 on, count is not `durationDays + 1` | 400    | "Add Day 0 and one day for each of the trip's 3 days" ("trip's 1 day" for one day) |
| Day 0 off, wrong count                    | 400    | unchanged (M3-06)                                                                  |
| `startsNightBefore` not a boolean         | 400    | "startsNightBefore must be true or false"                                          |

## Observability behavior

Not applicable: no new logs or audit entries; the request log line is unchanged.

## Assumptions

- Day 0 is not counted in `durationDays` (owner decision in web M1-04): a 3-day trip with Day 0 has 4 itinerary days.
- A departure date and a quotation's travel start date are the day the bus leaves, so Day 0 falls on it.
- Storing the switch as "first day is 0" avoids a migration and cannot disagree with the saved days.

## Decisions

- Q1 A (owner, December 5th, 2026): a full departure still counts as the next departure, the same as the public card.

## Test evidence

| AC                     | Level | File                                            | Test                                             |
| ---------------------- | ----- | ----------------------------------------------- | ------------------------------------------------ |
| AC-1, AC-2, AC-3       | unit  | `src/trips/trips.logic.spec.ts`                 | next departure date picks earliest scheduled     |
| AC-1, AC-2             | HTTP  | `test/trips-admin.e2e-spec.ts`                  | list rows carry the next departure date          |
| AC-4, AC-5, AC-6, AC-9 | unit  | `src/trips/trip-content.logic.spec.ts`          | Day 0 numbering and day count                    |
| AC-4, AC-5, AC-7       | HTTP  | `test/trip-content-admin.e2e-spec.ts`           | days save from Day 0, read back admin and public |
| AC-8                   | unit  | `src/itineraries/itinerary-dates.logic.spec.ts` | Day 0 falls on the start date                    |
| AC-8                   | HTTP  | `test/me-itineraries.e2e-spec.ts`               | itinerary dates with Day 0                       |
| roles                  | HTTP  | `test/trip-content-admin.e2e-spec.ts`           | existing M3-06 AC-11 role test, unchanged        |

Red (December 5th, 2026): unit 8 of the new tests failed (`nextDepartureDate` and `startsAtDayZero` missing, Day 0 numbered from 1, end date one day early); AC-6 already passed as a guard. HTTP: 7 failed in the three files (no `nextDepartureDate` or `startsNightBefore` in the answers, `400` for the Day 0 request, itinerary dates one day early).

Green: the slice's unit files 33 of 33; HTTP `trips-admin`, `trip-content-admin`, `me-itineraries` and `public-trips` 59 of 59. Lint, format check and typecheck clean; `openapi.json` exported (three changed shapes).

Full run (local test database, December 5th, 2026): unit 932 of 932 (65 files), HTTP 538 of 538 (54 files) in about 13 minutes.

## Implementation notes

- The list reuses the public card's pure rule (`selectNextDeparture`), so both always pick the same date.
- `startsNightBefore` is never stored: it is read from the first saved day number.
- The days request now allows 31 days (a 30-day trip plus Day 0); the day count rule still refuses a wrong count.
- Two existing tests changed with the spec: the list and detail key lists, and the empty days answer now has `startsNightBefore: false`.
