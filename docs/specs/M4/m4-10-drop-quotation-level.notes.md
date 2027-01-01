# M4-10 Drop the quotation level from the API: notes

Drafted December 7th, 2026; owner answers the same day. Built together with `M4-11-quick-quote-required-fields` on branch `M4-10-11-QuotationLevel-QuickQuoteFields` (owner: "can we do the m4-10 and m4-11 once?").

## Background

- Web `M4-09-m4-mockups` Q8 (December 6th, 2026): a quick quote is the guest's website request, a lead; staff quotations are all detailed. Q9 A: remove `level`.
- The first draft dropped the column and its `quotation_level` type with a migration.

## Owner answers (December 7th, 2026)

- Q2 Delete the saved quick or detailed values for good? Options: A drop the column (values lost); B keep the column but stop using it. Owner: "no, never delete anything permanently" (B). The column stays, made optional; old rows keep their value; the API never reads or writes it again. Recorded as a standing rule: never delete stored data for good.
