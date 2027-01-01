# M5-09 Customer filter on the staff quotations list: notes

Drafted December 10th, 2026 from the owner's request (web `M5-06` Q1 B: the "Link a quotation" picker lists only the booking request's customer's quotations).

## Alignment check (December 10th, 2026)

- M5-05 links a quotation only when the quotation's account equals the booking request's account (`422` "This quotation belongs to another customer" otherwise). The filter uses the same field, so the picker never offers a quotation that would fail.
- A quotation's account is copied from its lead when it is created, and from the original when it is duplicated (M4-03); M5-06 sets it when staff link the lead. So the filter also finds older quotations once the lead is linked.
- The sales scope (decision 32: sales see only quotations of their own leads) stays; M5-05 already answers `404` "Quotation not found" when sales link a quotation they cannot see, and the web M5-06 spec expects that.
- Web `M5-06` API table: `listQuotations` with `q` and "the customer filter of API M5-09 (the request's `customer.id`)". The parameter name is Q1.

## Approval (December 10th, 2026)

Owner: "1 a - approved - run prompt b".

| Q        | Question                | Options                    | Answer     |
| -------- | ----------------------- | -------------------------- | ---------- |
| Q1       | Name of the parameter   | A `customerId`; B `userId` | A          |
| Approval | Owner approved the spec |                            | "approved" |
