# M5-02 Customer itineraries: notes

Owner answers, December 3rd, 2026. All eight M5 specs were drafted together because the client asked for delivery; the owner chose the build order 06, 01, 04, 05, 07, 08, 02 (03 last).

## Q1 What counts as a booked trip

Options: A an accepted quotation with a trip line (works now); B wait and build after M6 trip runs; C A plus confirmed booking requests for a trip.
Owner: "keep suggestions" (A). Trip runs, the real "confirmed trip", only arrive in M6; A lets M5 ship now, and M6 switches the source to trip runs.

## Approval

The owner replied "keep suggestions" to the list of recommended answers for all M5 slices, which approved the specs the same day.

## Other notes

- Found while drafting: `/me/itineraries` and the "Travelled with us" badge both depend on trip runs (M6), which led to Q1.
