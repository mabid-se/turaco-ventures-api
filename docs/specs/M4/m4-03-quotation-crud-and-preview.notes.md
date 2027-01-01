# M4-03 notes: quotation CRUD, preview and duplicate

## Owner decisions (December 1st, 2026, in chat)

Owner's words: "1 a, 2 a, 3 a, 4 a".

- **Q1 A, number at creation.** The milestone listed numbering under M4-04, but decision 12 says every quotation gets a real `QT-YYYY-####` number and the web shows it on every saved quotation. The number is given inside the create (and duplicate) transaction from a counter row per Pakistan year, the same pattern as `lead_number_counter`, so two quotations saved at once never share a number and a failed save gives the number back. M4-04 keeps status changes and expiry. Rejected: B (no number until M4-04, which would mean a nullable column and a backfill).
- **Q2 A, duplicate keeps prices.** Example: a quick quote used PKR 18,000 a night and the rate is now PKR 20,000; the copy still shows PKR 18,000. Prices change only when staff change the copy's lines, which prices every line again (AC-5). Rejected: B (price the copy again at today's rates).
- **Q3 A, default validity.** An empty `validUntil` becomes the creation date (Pakistan calendar day) plus 7 days. Rejected: B (staff must choose) and C (no validity, which would leave nothing for M4-04's automatic `expired`).
- **Q4 A, archiving a lead with quotations.** Left open by M4-01. Archiving stays allowed; the lead's quotations stay listed and readable, and creating a new one on the archived lead answers `404` `Lead not found`. No change to the leads archive route. Rejected: B (refuse the archive with `409`).
