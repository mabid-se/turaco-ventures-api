# M9-10 New quotation PDF design: notes

Drafted December 28th, 2026. Owner answers, December 28th, 2026: "keep suggestions", so Q1 A, Q2 A, Q3 A.

## Questions asked

- Q1 Welcome and closing words: A fixed text in the app; B staff can change them on each quotation.
- Q2 Price a person: A staff type the number of people and the app divides the total; B staff type the price a person; C total only.
- Q3 Name at the end: A "Team Turaco Ventures" with the company contacts; B the staff member who made the quotation; C always "Muhammad Abid".

## Change after the first designs (owner, December 28th, 2026)

"We won't give the quotation cost details. We just give the total amount and what's included whats not. I like the design A But I like the headers of Design C the Background image. [...] But background image will be dynamic depending on the trip/destination/service name."

- Read as: the discount and subtotal are hidden too. The price a person (Q2 A) stays, because it is the same total, and staff can leave it out.
- Today's share link and "My quotes" also send service prices, so hiding them on the PDF alone would not be enough.

Second round, the same day: a shadow under the guest card, gradients over the photo, "Prepared for" and "Received from" renamed, "Expected departure", the departure city ("very crucial because for big cities fuel costs a lot"), adults + children, a dimmer page, a separate footer, and icons for the contacts.

- Icons are drawn shapes, so no icon font or package is needed.
- The departure city is printed for the customer. It does not change any price by itself; staff still set the prices.

Q6 (package `sharp`): A add it; B no package, WebP photos skipped and PDFs up to 5 MB. Owner: "approved", so A.

## What the two samples have

Files: `docs/sample quotes/Quote - 1.pdf` (5 days, PKR 2,300,000 in total) and `Quote - 2410. 50.pdf` (15 days, PKR 280,000 a person).

- Both: from, date, subject (the title), welcome, day-by-day plan as bullets, one price, included list, four terms, closing words, name, phones, email.
- "Not included" appears only inside the days ("Jeep cost is not included in the package").
- The 15-day sample has 14 days, and the 5-day sample's closing names Swat, which is not in its plan. Fixed closing words (Q1 A) avoid the second slip.
- The samples print 0349 5358858. The app's company details have +92 305 3554532 for WhatsApp instead; the app's values are used.

## Why it is built this way

- **Plan saved on the quotation, not read from the trip.** Both samples are custom tours, and a quotation must not change after it was sent. This is the same snapshot rule as names and prices.
- **Plain text for the days.** A trip day holds HTML from the editor (M7-11). The PDF library (`pdfkit`) cannot draw HTML, so formatting would be lost silently. A text box with "- " bullets covers everything in the samples.
- **8,000 characters a day.** A trip day has up to 5,000 readable characters plus 15 timed stops of about 135 characters each, so a full trip day fits after copying.
- **The API makes the copy.** The web would otherwise need its own HTML-to-text rules.
- **Fonts in the repo.** Fraunces and Barlow are the website's fonts (SIL Open Font Licence, files and licences already in the web repo's `docs/design/mockups/assets/fonts/`). Today's PDF uses Helvetica.
- **Shared layout.** `src/pdf/pdf-layout.ts` also draws the receipt header, so the new design needs its own pieces until M9-11 moves the receipt over.

## Cancellation line

| When                                 | `/terms` page | PDF today               |
| ------------------------------------ | ------------- | ----------------------- |
| 7 days or more                       | 10%           | 10%                     |
| 3 to 6 days                          | 30%           | 30% ("3 days or more")  |
| Less than 3 days, more than 24 hours | 50%           | only "48 hours or less" |
| 24 hours or less, or not showing up  | 100%          | 100% (no "no show")     |

The terms are one list in `src/common/company/company.constants.ts`, used by the PDF, the share link and the customer's quote, so all three change together.

## Seen on the way, not in this slice

- "My itineraries" (M5-02) shows the trip's own days. A customer with a custom plan would see a different plan there. It needs its own small slice.
