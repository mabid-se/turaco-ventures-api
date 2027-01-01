# M9-02 Readable ids in addresses: notes

Drafted December 31st, 2026. The request: `shared: milestones/M9-owner-requests.md`, M9-02.

## Why the lead address has dashes

The web app's `src/proxy.ts` runs the sign-in redirect and the maintenance page on every address except those with a dot (it takes them
for files such as `/sw.js`). `/admin/leads/TV-2611.58` would skip both. The API would still refuse a guest, so no data would leak, but the
person would not be sent to the login page. A space in an address would also show as `%20`. So: `TV 2611.58` on screen, `TV-2611-58` in the address.

## Pages that show a long id today

| Web page                                       | Item               |
| ---------------------------------------------- | ------------------ |
| `/admin/destinations/[id]`, `trips/[id]`       | slug exists        |
| `/admin/hotels/[id]`, `transport/[id]`         | new slug           |
| `/admin/leads/[id]`, `quotations/[id]`         | number exists      |
| `/admin/quotations/new?leadId=`                | the lead's         |
| `/admin/vendors/[id]`                          | code exists        |
| `/admin/trip-runs/[id]`                        | new number         |
| `/admin/trip-runs/[id]/expenses/[expenseId]`   | new number         |
| `/account/quotes/[id]`, `bookings/[id]`        | number, new number |
| `/account/itineraries?trip=<quotation>-<slug>` | the quotation's    |
| `/admin/trips/[id]/costs` (web M9-01, coming)  | the trip's         |

The itinerary response names its quotation only by long id today, so AC-7 adds the number there too.

## Reasons

- **All routes, not only the page's first one.** The trip run page loads its run, expenses, payments and summary together from the id in the
  address. If only one route knew the readable id, the page would have to wait for it first.
- **One shared reader.** It turns the readable id into the long id before the service runs, so the services and their ownership checks do not change.
- **The long id is tried first.** A slug can never be mistaken for one in practice.
- **Reserved words.** `/admin/hotels/new` is a web page and `GET /admin/hotels/creators` is an API route; the same for vehicles, trips and destinations.
- **`404` instead of `400`.** `not-a-uuid` has the shape of a valid slug. About 25 test files check the `400` today; those checks change with this spec.
- **Counters** follow quotation and receipt numbers: one row a year, raised in the saving transaction. Counter rows are never removed, so the nightly backup check needs no change.
- **Backfill** follows M2-13: rows are numbered by their creation date in Pakistan time, and the counter carries on from there.
- **Customers and numbers.** `BR-2026-0007` tells a customer roughly how many requests came before theirs. Quotation numbers already do.

## The questions as asked

Answered December 31st, 2026: "keep suggestions", so A for all four.

Q1 A hotel is renamed from "Pine Park" to "Pine Park Resort". What happens to its address?
A: it stays `pine-park`, and nobody types slugs. B: staff can edit it, as for trips. Recommended: A, because these pages are only for staff.

Q2 How should trip run and booking request numbers look? Customers will see the booking one.
A: `TR-2026-0001` and `BR-2026-0001`, starting again each year, as quotations do. B: `TR-001`, never starting again, as vendors do. Recommended: A.

Q3 Expenses have their own page too: `/admin/trip-runs/TR-2026-0004/expenses/6124bc8a-...`. They were not in your list.
A: give them a number, `EX-2026-0001`. B: leave the long id there. Recommended: A, or one long id stays visible.

Q4 A customer calls about "BR-2026-0007". Should the staff search find it?
A: yes, in the trip run and booking request lists. B: no, only by name as today. Recommended: A.
