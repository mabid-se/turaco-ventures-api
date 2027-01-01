# M5-01 Customer quotes: notes

Owner answers, December 3rd, 2026. All eight M5 specs were drafted together because the client asked for delivery; the owner chose the build order 06, 01, 04, 05, 07, 08, 02 (03 last).

## Q1 PDF download for customers

Options: A add `GET /me/quotes/:id/pdf` now, reusing the M4-05 renderer; B no PDF, the customer uses the page only.
Owner: "keep suggestions" (A). The renderer already exists, so the route is small, and customers expect to save a quote they were sent. Built as AC-6.

## Approval

The owner replied "keep suggestions" to the list of recommended answers for all M5 slices, which approved the specs the same day.
