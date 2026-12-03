# M5-05 Booking requests (staff): notes

Owner answers, December 3rd, 2026. All eight M5 specs were drafted together because the client asked for delivery; the owner chose the build order 06, 01, 04, 05, 07, 08, 02 (03 last).

## Q1 Should a booking request also appear in the leads inbox

Options: A it stays in the booking requests list only; sales add a manual lead (M4-01) when they want to quote; B it also creates a lead linked to the customer's account.
Owner: "keep suggestions" (A). Simpler now; B can follow if sales miss requests in the inbox.

## Approval

The owner replied "keep suggestions" to the list of recommended answers for all M5 slices, which approved the specs the same day.

## Other notes

- Learnt while building: the filters follow the M3-09 style, so the contract says `statusMode` and `kindMode` instead of one `mode`.
