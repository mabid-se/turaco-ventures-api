# M4-02 notes: quotation pricing logic

## Owner decisions (November 30th, 2026, in chat)

Owner's words: "1 a, 2 a, 3 a, 4" (Q4 not answered yet).

- **Q1 A, margin formula (decision 25).** Sell prices stay as staff set them (rate sell price, or a staff unit price). Margin = quotation total (after discount) minus the sum of line costs. Only `super_admin` sees it, for reporting. Rejected: B (a per-line "below cost" flag) and C (sell price = cost + fixed markup %, which would ignore the rate sell prices staff already maintain).
- **Q2 A, missing cost.** If any line has no cost (an extra, a trip, or a hotel or vehicle rate without `cost_price`), `costTotal` and `margin` are `null` for the whole quotation, so the owner never sees a profit that is too high. Rejected: B (margin over costed lines only, with "2 of 3 lines costed").
- **Q3 A, two valid rates on one day.** Example: always-valid PKR 12,000 and "Summer peak" PKR 18,000 (June to August); a stay on July 5th is quoted at PKR 18,000. Public cards keep the M1 "lowest valid today" rule (M3-03 Q4), so `src/common/listing/public-listing.logic.ts` does not change in this slice. Rejected: B (change the cards too) and C (lowest rate everywhere).

## Q4 A, child price (owner, November 30th, 2026: "approved run prompt b")

The owner approved the spec without naming a letter for Q4, so the recommended option was taken. With a staff child price, a trip line becomes two lines, `<trip> (adults)` and `<trip> (children)`, each with its own unit price, which fits the planned `quotation_item` columns (quantity, unit price, line total) with no extra column. Without a child price, children pay the adult price on one line. Rejected: B (one line with a child price column, which needs a migration in M4-03).
