# M4-04 notes: quotation status and expiry

## Scope

The milestone listed "QT numbers in a transaction" under M4-04, but M4-03 Q1 A already gives every quotation its `QT-YYYY-####` number at creation (and duplicate). This slice keeps the file name from the milestone and covers only status changes and expiry.

## Owner decisions (December 1st, 2026, in chat)

Owner's words: "keep suggestions - approved".

- **Q1 A, separate status route.** The milestone put status inside `PATCH /admin/quotations/:id`, but that route only changes drafts (`409` otherwise), while a status change must work on a sent quotation. A separate `PATCH /:id/status` keeps both rule sets simple and shows as its own operation in Swagger. Rejected: B (`status` inside `PATCH /:id`).
- **Q2 A, late "yes".** Example: a 7-day quote, the customer says yes on day 9. Staff duplicate it (a new draft with the same prices, M4-03 Q2 A), check the date and send the copy. Rejected: B (accept an expired quotation as it is).
- **Q3 A, expiry on read.** The row keeps `sent`; every read and list filter compares `valid_until` with today's Pakistan date and shows `expired` from the day after. No job, because the Render free plan sleeps and a scheduler needs a new dependency. Rejected: B (a daily job writes `expired`).
- **Q4 A, accepted quote and the lead.** The lead only gets a history note; staff move it to `confirmed` themselves, perhaps after the advance payment. Rejected: B (the lead moves to `confirmed` automatically).
- **Q5 A, dashboard.** `openQuotations` on `GET /admin/dashboard` counts sent quotations that have not expired, starting with this slice (it was `0` since M2-07). Built scoped like the quotation list: `sales` counts the quotations of their own leads, every other staff role counts all (operations and accounts already read every quotation), so the number matches `GET /admin/quotations?status=sent` for that person. Rejected: B (drafts too) and C (wait for M4-08).
