# M5-03 Customer payments and receipts: notes

Owner answers, December 3rd, 2026. All eight M5 specs were drafted together because the client asked for delivery; the owner chose the build order 06, 01, 04, 05, 07, 08, 02 (03 last).

## Q1 When to build it

Options: A build right after the M6 payments slice, as a thin layer on it; B pull the payment table and receipt PDF into M5 now.
Owner: "keep suggestions" (A). Payments, receipt numbers and the receipt PDF are M6 work; A lets M5 ship without waiting for finance. The spec stays `draft` until then.

## Approval

The owner replied "keep suggestions" to the list of recommended answers for all M5 slices, which approved the specs the same day.

## Other notes

- Owner asked "m5 is complete?" after the build: answered no; M5-03 waits for M6, the branch is not merged, and the acceptance check and web screens are open.

## Refresh on the built M6 payments (December 10th, 2026)

Owner's choice in web `M5-10-m5-mockups` Q1 A: approve and build M5-03 now, alongside the web mockups. The draft was refreshed against what M6-03 and M6-04 actually built:

- A payment belongs to a trip run (`payment.trip_run_id`), not to a quotation. The run carries `user_id`, copied from the quotation when the run is made from one.
- M5-06 (link a lead to an account) updates the lead and its quotations, not trip runs. A run made before the link keeps `user_id` empty, hence Q1.
- The M6-04 receipt PDF never selects the payment note, the receiver or the run notes, so the customer can get the very same file.
- "What it paid for" follows the web mockup `m5-05-my-payments`: the quotation number, else the trip run title. The spec sends both fields and lets the web choose.

## Q1 Run made before the lead was linked (December 10th, 2026)

Options: A hers through the run's account or its quotation's account (no migration); B only the run's account (she sees nothing); C also link trip runs in M5-06 (changes the leads module).
Owner: "keep suggestion but make sure aligned with both api and web docs" (A).

Alignment check, same day:

- API docs: the M5 milestone and `docs/requirements-full.md` list the same two routes for the customer; M6-03 and M6-04 leave `/me/payments` and the customer receipt to M5-03; the M6-04 notes say M5-03 reuses its receipt with an ownership check. All match.
- Web docs: mockup `m5-05-my-payments.html` (approved) and web spec `M5-10` AC-7 show receipt number, paid date, "For" (quote number, else trip title), method, reference, amount and "Download receipt", newest first, with an empty state. All match.
- One gap fixed: the mockup links the quote number to the quote's detail page, which needs the quotation id. Rows now carry `quotationId` next to `quotationNumber` (both `null` when there is no quotation, or it is archived or not hers, so the link never leads to a 404).
- Web follow-up: the API-fields table in web `M5-10` (row "My payments") lists `quotationNumber` only; the web screen slice reads `quotationId` from the synced `openapi.json`.

## Approval (December 10th, 2026)

Owner: "approved. record QnAs in notes. run prompt b". Q&A of this round:

| Q         | Question                                                                                                      | Options                                                                         | Answer                                                                          |
| --------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Q1        | A trip run made before the lead was linked to the account (M5-06 links quotations, not runs): whose payments? | A run's or quotation's account; B run's account only; C also link runs in M5-06 | A ("keep suggestion")                                                           |
| Alignment | Owner asked to make sure the spec matches the API and web docs                                                |                                                                                 | Done: `quotationId` added for the mockup's quote link; the rest already matched |
| Approval  | Owner approved the spec                                                                                       |                                                                                 | "approved"                                                                      |
