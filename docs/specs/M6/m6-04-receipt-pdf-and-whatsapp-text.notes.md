# M6-04 Receipt PDF and WhatsApp text: notes

Drafted December 5th, 2026. Spec `docs/specs/M6/M6-04-receipt-pdf-and-whatsapp-text.spec.md`.

## Found while drafting

- The milestone table gives both routes to `accounts` and `super_admin` only. M6-03 already lets `admin` read every payment and `sales` read payments on runs from their own leads (M6-03 Q2), and the quotation PDF follows "same as reading the quotation" (M4-05). Q1 asks which rule wins.
- The receipt layout copies the quotation PDF (M4-05): `pdfkit` (already installed), the logo in `src/pdf/assets/logo.png` and the company details in `src/common/company/company.constants.ts`. No new dependency.
- `src/payments/payments.controller.ts` is 119 lines (limit 150), so the two routes get their own controller, as the quotation PDF and WhatsApp routes did.
- The trip run stores its own `customerName` (M6-01), so the receipt works for runs made from scratch too; the lead's phone and email are never read.
- `paidAt` is the only date printed. The date the payment was recorded (`createdAt`) can differ, but customers care about when they paid.
- "Paid so far" at a receipt (Q2 A) counts live payments with an earlier `paidAt`, or the same `paidAt` and a lower receipt number, plus this one. Editing or archiving an earlier payment changes old receipts; that is accepted, because the receipt then shows the corrected history.
- Overpaid (balance below 0): the PDF and text say "Fully paid" rather than a negative balance; the JSON list in M6-03 still returns the negative number.
- The payment `note` is staff-only (it may say "collected by the guide" or similar), so it never appears on the receipt.
- M5-03 (`/me/payments/:id/receipt`) will reuse the same view builder and template with an ownership check.
- An edited payment keeps its receipt number; its receipt shows the new values (M6-03 Q1).

## Owner answers (December 5th, 2026)

Owner: "1 a, 2 a, 3 a, 4 a", then "approved". Every recommended answer was taken; the spec was approved the same day.

- Q1 A: the receipt and text follow `payments:read` (M6-03): `super_admin`, `accounts`, `admin` see every payment; `sales` only runs from their own leads (others `404`); `operations` `403`. Rejected: B (only `accounts` and `super_admin`, as the milestone table said).
- Q2 A: "Paid so far" and the balance count payments up to this receipt, so `RC-2026-0008` keeps saying balance 70,000 after a later payment. Rejected: B (today's totals), C (no totals).
- Q3 A: WhatsApp text in English and Urdu, as quotations (M4-07). Rejected: B (English only).
- Q4 A: no "Received by" staff name on the PDF or in the text. Rejected: B (on the PDF only).
