# M9-10 New quotation PDF design

Status: implemented
Repo: api
Related spec: API `M4-05-quotation-pdf`, `M4-06-share-link-and-public-quote`; web M9-10 (builder form and share page, not written yet); M9-11 (receipt, same design)
Drafted: December 28th, 2026
Approved: December 28th, 2026 (owner, in chat: "approved"), after the total-only rule (Q4) and design D (Q5)
Notes: `docs/specs/M9/m9-10-quotation-pdf-design.notes.md` (samples compared, reasons)

## Goal

The quotation PDF gets a modern design and the content of the owner's own quotes: a title, a welcome, a day-by-day plan, what is included, and closing words.
Staff write the plan on the quotation itself, starting from a copy of a trip.

## Non-goals

- The receipt (M9-11): it keeps today's look until its own slice.
- The web form, share page and "My quotes" page (web M9-10). The WhatsApp text does not change.
- No deposit, 15-day confirmation or tax line (owner, December 27th, 2026). No Urdu in the PDF.
- The customer's "My itineraries" page still shows the trip's own plan, not the quotation's.

## Design

Design D, `docs/design/quotation-pdf/design-d.pdf`: design A with the photo header of design C and one total. The page is a soft sand colour, and the footer is a navy band with icons. The changing photo is in `design-d-headers.pdf`.

## Acceptance criteria

AC-1 Save a plan
Given a draft quotation, when staff save a title, departure city, adults and children, days, and included and not included lines,
then the detail returns them in the same order; a sent quotation still refuses changes, as today.

AC-2 Start from a trip
Given a trip with days and an included list, when staff ask for its quotation plan,
then they get the title, departure city, days and lists as plain text, ready to edit; nothing is saved yet.

AC-3 The plan is a copy
Given a saved quotation plan, when the trip is changed or archived later,
then the quotation keeps its plan. Duplicating a quotation copies the plan too.

AC-4 PDF content
Given a quotation with a plan, when its PDF is opened,
then it shows, in order: title, guest details, welcome, day-by-day plan, included, not included, total price, notes, terms, closing words.

AC-5 Day dates
Given a travel start date of July 5th, 2027, when the plan is printed,
then Day 1 shows "July 5th, 2027", Day 2 the next day; a Day 0 takes the start date instead. Without a start date, no dates.

AC-6 Guest details and persons
Given 10 adults, 2 children and Islamabad, when the PDF is opened, then the card shows Guest, Expected departure, Departing from, Persons ("10 adults + 2 children") and Valid until; an empty one is left out.
The total shows "for 10 adults + 2 children", or with no children "PKR 40,000 a person for 12 adults" (Q2).

AC-7 Terms match the website
Given any quotation, when its terms are read,
then the cancellation line has the four steps of the `/terms` page (see Terms), and the last line links to that page.

AC-8 Older quotations
Given a quotation saved before this slice, when its PDF is opened,
then it has the new design and terms; the title is "Quotation QT-2026-0001" and the days are left out.
Any quotation with no included list shows its service names under "Included", without prices.

AC-9 Total only, everywhere
Given any quotation, when a customer sees it (PDF, share link, "My quotes"), then all show the same content and only the total:
no service price, quantity, subtotal or discount, and still no costs, vendors, contact details or staff names. Staff still see the prices.

AC-10 Header photo
Given a quotation, when its PDF is made, then the header uses the first photo found (see Header photo). A photo that is missing or slow never stops the PDF.

AC-11 Long plans
Given a 15-day plan, when the PDF is made,
then no text is cut or overlapping, a day's heading never sits alone at the page bottom, and pages show "Page 2 of 4".

AC-12 Readable header (owner, December 29th, 2026: sample D2 with slightly smaller text)
Given any header photo, when the PDF is made, then the full-colour logo sits on a cream card at the top left. "Quotation", the number, the date and the status sit at the top right, bold and level with that card, beside a thin amber line.

## Affected modules

- `src/quotations/`: input, detail, duplicate, share link, customer quote and PDF content. `src/trips/`: the plan route.
- `src/common/company/`: terms, welcome and closing words. `src/pdf/`: the new layout, and the website's fonts (Fraunces and Barlow, free licence). New npm package `sharp` (Q6).
- Prisma: `Quotation` and two new tables.

## API contract

| Method and path                                                   | Request          | Responses                              |
| ----------------------------------------------------------------- | ---------------- | -------------------------------------- |
| `POST /admin/quotations`, `GET` and `PATCH /admin/quotations/:id` | new fields below | as today, plus the new fields          |
| `GET /admin/trips/:id/quotation-plan` (`getQuotationPlan`)        | none             | `200` plan; `400` `401` `403` `404`    |
| `GET /admin/quotations/:id/pdf`, `GET /me/quotes/:id/pdf`         | none             | `200` PDF, new design                  |
| `GET /public/quotes/:token`, `GET /me/quotes/:id`                 | none             | content of AC-4; prices removed (AC-9) |

| New field (all optional) | Rule                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| `title`                  | up to 120 characters                                                                                   |
| `departureCity`          | up to 80 characters; a copied plan starts with the trip's main city                                    |
| `adults`, `children`     | 1 to 1,000; 0 to 1,000                                                                                 |
| `days`                   | up to 31; each has `title` (120), `details` (8,000), `meals`, `overnightPlace` (80), `travelTime` (80) |
| `startsNightBefore`      | `true` makes the first day Day 0, as on trips                                                          |
| `inclusions`             | up to 40; each is `included` or `excluded` with `text` (200)                                           |

- `details` is plain text. A line starting with "- " prints as a bullet. On a change, a field left out stays as it is; an empty list clears it.
- Customer quotes lose `subtotal`, `discount` and each item's `quantity`, `unitPrice` and `lineTotal`. They also return `pricePerPerson`, `welcome` and `closing`, so the web never calculates or repeats them.

## Header photo

In order: the quotation's first trip (else the trip the customer asked for), that trip's destination, the destination the customer asked for, the first hotel, the first vehicle, and last our own mountain photo kept in the app. Only photos from our own storage are loaded, for at most 3 seconds. The photo is made smaller and darker, so white text is always readable.

## Data and transaction behavior

- Migration `m9_10_quotation_plan`: new empty columns `title`, `departure_city`, `adults` and `children`; new tables `quotation_day` and `quotation_inclusion`. It only adds; no saved data changes. A quotation and its plan are saved together or not at all (one transaction).
- Copying a trip turns formatted text into plain text, timed stops into bullets, and leaves photos out.

## Authorization behavior

| Role                     | Write a plan, copy from a trip  | Read it and the PDF             |
| ------------------------ | ------------------------------- | ------------------------------- |
| `super_admin`, `admin`   | every quotation                 | every quotation                 |
| `sales`                  | their leads' only; others `404` | their leads' only; others `404` |
| `operations`, `accounts` | `403`                           | every quotation                 |
| `customer`               | `403`                           | their own, never a draft        |
| guest                    | `401`                           | only through a share link       |

Any role that may create quotations can copy from any trip that is not archived.

## Error behavior

| Case                                     | Status | Message                         |
| ---------------------------------------- | ------ | ------------------------------- |
| A field breaks its rule                  | `400`  | the standard validation message |
| Plan of a missing or archived trip       | `404`  | `Trip not found`                |
| Changing a quotation that is not a draft | `409`  | today's message                 |

## Observability behavior

As today: saves and downloads log the quotation id, number and actor id. Titles, plans, names and prices are never logged.

## Terms

The other lines stay as they are. The cancellation and last lines become:

- "If you cancel, we keep a share of the registration fee: 10% at 7 days or more before the trip; 30% at 3 to 6 days; 50% at less than 3 days but more than 24 hours; 100% at 24 hours or less, or if you do not show up."
- "Full terms: <website>/terms. They are signed at the start of the trip."

## Assumptions

- One A4 PDF for print and phone, with text large enough to read on a phone. The share page is the version made for phones.
- Release: the web stops showing service prices first, then this API goes live, so no page breaks.
- The PDF is made fresh each time, so quotations already sent also get the new design and terms.

## Decisions (owner, December 28th, 2026)

- Q1 A: the welcome and closing words are fixed text in the app, the same on every quotation.
- Q2 A: staff type adults and children. Without children the app also prints the price a person ("about PKR 33,333" when not exact); with children it does not, because they may pay less.
- Q3 A: the PDF ends with "Team Turaco Ventures" and the company phone, WhatsApp and email.
- Q4 and Q5: customers see only the total (AC-9); design D, with a photo that follows the trip, destination or service. Labels: "Guest" (quotation) and "Paid by" (receipt, M9-11).
- Q6 A: the free package `sharp` is added, so WebP photos work and the PDF stays small.

## Test evidence

| AC           | Level       | File                                                                              | Test                                                 |
| ------------ | ----------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| AC-1         | HTTP        | `test/quotations-plan.e2e-spec.ts`                                                | saves, changes, clears; limits; sent refused         |
| AC-2, AC-3   | unit + HTTP | `src/quotations/quotation-plan.logic.spec.ts`, `test/quotations-plan.e2e-spec.ts` | copy as plain text; trip change; duplicate           |
| AC-4 to AC-8 | unit + HTTP | `src/quotations/quotation-pdf.logic.spec.ts`, `test/quotations-pdf.e2e-spec.ts`   | order, dates, Day 0, guest card, persons, terms, old |
| AC-9         | HTTP        | `test/public-quotes.e2e-spec.ts`, `test/me-quotes.e2e-spec.ts`                    | same content, no prices, nothing internal            |
| AC-10        | unit + HTTP | `src/quotations/quotation-photo.logic.spec.ts`, `test/quotations-pdf.e2e-spec.ts` | order of photos; WebP; missing photo uses ours       |
| AC-11        | HTTP + hand | `test/quotations-pdf.e2e-spec.ts`                                                 | 15 days: all text there, page numbers; looked at     |
| AC-12        | unit        | `src/pdf/quotation.template.spec.ts`, `src/pdf/header-photo.spec.ts`              | details level with the logo card; readable on white  |
| roles        | HTTP        | `test/quotations-plan.e2e-spec.ts`                                                | each role allowed or forbidden                       |

Results (December 28th, 2026):

- Red: unit 15 failed, 50 passed; HTTP 13 failed, 19 passed, and `quotations-pdf` could not load (no header photo code yet).
- Green: full `npm test`: unit 1313 passed, HTTP 842 passed.
- Looked at: a 5-day, a 15-day and an old quotation, next to `design-d.pdf`.
- Known limit: the API refuses any request over 100 KB, so 31 days of 8,000 characters each cannot be saved at once.
- AC-12 (December 29th, 2026): red 2 failed; green with sent, draft, white photo and long title. Looked at next to sample D2.
