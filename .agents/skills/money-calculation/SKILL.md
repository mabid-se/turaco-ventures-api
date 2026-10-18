---
name: money-calculation
description: Quotation totals, payments and summaries with whole-rupee integers. Use for pricing, rate lookup and any money-changing write.
---

# Money calculation

## When to use
Quotation pricing, payment balances, expense totals, trip profit and loss.

## Rules
- Money is a whole PKR integer everywhere (Int in Prisma, number in TypeScript). No decimals, no floats.
- All pricing logic lives in a pure file (src/quotations/pricing.ts). No Nest, no Prisma, no I/O. Unit tests come first.
- Steps: rate valid on the quotation date (a rate with no dates is always valid; with dates only inside the range) -> line_total = quantity x unit_price -> subtotal -> total = subtotal - discount (discount cannot exceed subtotal). Hotel quantity = rooms x nights; vehicle quantity = vehicles x days.
- Each saved line stores a snapshot of the name and unit price. Later rate changes never alter saved quotations.
- Staff may override a unit price on a line; it applies to that quotation only.
- The server never trusts a total from the client. A `POST .../preview` endpoint returns the calculation without saving.
- Writes that change money run in one database transaction.

## Required test (write first)
Hotel 3 rooms x 4 nights x PKR 8,000 = 96,000; Coaster 1 x 5 days x 30,000 = 150,000; Extra 1 x 10,000. Subtotal 256,000, discount 6,000, total 250,000. Add: discount larger than subtotal is rejected; rate with dates outside the range is not used; price override; zero lines.

## Checklist before finishing
- Pure unit tests cover every branch of pricing.ts
- HTTP test proves a tampered client total is ignored
