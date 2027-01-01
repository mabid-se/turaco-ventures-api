# M3-04 notes: vehicles and rates

## Owner decisions (November 25th, 2026, in chat)

Owner's words: "keep suggestions and specs approved if no more questions."

- **Q1 A, vendor type.** Only vendors with the `transport` type can be linked to a vehicle, the same rule as hotels (M3-03 Q2). It stops a wrong link (for example a hotel vendor on a Prado), which matters because M6 uses the link to know who to pay. The web dropdown can use `GET /admin/vendors?type=transport` (M3-01). The type is checked only when the link is saved, so removing `transport` from a vendor later keeps its existing links.
- **Q2 A, repeated names.** Two vendors can both offer a "Toyota Hiace" at different prices, so the name is not unique. Staff tell the rows apart by the vendor shown in the list and detail. No index or migration is needed for this.
