# M3-01 vendors CRUD notes

Date: November 15th, 2026
Spec: `docs/specs/M3/M3-01-vendors-crud.spec.md`
Next slice: `docs/specs/M3/M3-01b-vendor-bank-accounts.spec.md` (notes in `m3-01b-vendor-bank-accounts.notes.md`)
Web counterpart: the M3 vendors admin page (spec not written yet)

## Q&A decisions (owner confirmed)

1. **Q: Which vendor types do we need?**
   - **A: `hotel`, `transport`, `guide`, `restaurant`, `campsite`, `activity`, `porter`, `tour_operator` and `other`.**
   - **Why:** the requirements list only hotels and transporters. The owner added guides and restaurants, then accepted the suggested extras: campsites at lakes and meadows; activity providers for jeep safaris, boating, paragliding and horse riding; porters and mules for treks; other agencies we share groups with; and a catch-all `other` so staff are never stuck.
   - **Example:** a camp owner at Sheosar Lake is saved with `types: ["campsite"]`. A new kind of vendor later needs only a small migration that adds a value to the enum.

2. **Q: Which fields are required?**
   - **A: The name, at least one type and the main phone number. Everything else is optional.**
   - **Why:** a vendor without a phone number is no use to the team. The other details can be filled in later.
   - **Example:** staff can save "Karim Hotel Skardu", type `hotel`, phone `0300 1234567` and add the address next week.

3. **Q: Do we need a separate WhatsApp number?**
   - **A: No. The main phone is assumed to be on WhatsApp. There is an optional secondary contact (name and phone) and an optional address.**
   - **Why:** almost every vendor number in Pakistan has WhatsApp, so a second field for the same number would just be typed twice. A manager or second number goes in the secondary contact.
   - **Example:** main contact Karim Baig `+923001234567`; secondary contact "Ali (manager)" `+923451234567`.

4. **Q: Can staff restore an archived vendor?**
   - **A: Not in this slice. It is a later task.**
   - **Why:** archiving should be rare, and keeping the slice small matters more. The suggested later design is `PATCH /admin/vendors/:id` with `{ "archived": false }`, for operations and the super admin.
   - **Example:** staff can still see archived vendors with `GET /admin/vendors?archived=true`. They just cannot bring one back yet.

5. **Q: One owner often runs a hotel, a restaurant, guiding and 4x4 jeeps. How do we record that?**
   - **A: Both ways are allowed. Staff can use one vendor with several types, or one vendor per business that shares the same phone number.**
   - **Why:** a vendor has a list of `types`, not just one, and the phone number does not have to be unique. Neither way is forced, so staff can record a business the way they think about it.
   - **Example:** "Karim Hotel Skardu", "Karim Guide Skardu" and "Karim Prado Skardu" as three vendors with the same phone. Or one vendor "Karim Baig (Skardu)" with `types: ["hotel", "guide", "transport"]`. Later (M3-03, M3-04), his hotel and his Prado each link to whichever vendor staff choose.

6. **Q: How is a vendor identified? Is it by phone number?**
   - **A: No. Every vendor gets a human-readable code: `VN-0001`, `VN-0002`, and so on. The phone is only contact information.**
   - **Why:** the first draft refused a second vendor with the same phone (`409`). The owner pointed out that a phone number is not an identifier, because one owner can have several businesses on one number. So the `409` and the unique phone rule were removed, and a code was added that people can read out and search for.
   - **Example:** "Please check VN-0012" is clear on a call or in a WhatsApp group. The code is set by the database, never changes and is never reused, even after archiving. After `VN-9999` comes `VN-10000`. Inside the system, URLs still use the vendor's UUID.

7. **Q: What can staff search by?**
   - **A: The search box (`q`) matches the vendor code, any part of the vendor name, or the main or secondary phone.**
   - **Why:** these are what staff have in hand when looking for a vendor. A phone search returns every vendor with that number, which also helps staff notice a business before they add it twice.
   - **Example:** `q=vn-12`, `q=VN-0012` and `q=vn12` all find VN-0012. `q=karim` finds every vendor with "karim" in the name. `q=0300 1234567` finds all three Karim businesses. Searching a contact person's name is not included; that can be added later if staff need it.

8. **Q: Where does the phone search code live?**
   - **A: The existing leads helper `phoneSearchDigits` moves to `src/common/phone/` and is shared by leads and vendors.**
   - **Why:** both searches need the same rule (strip spaces, dashes, `+` and leading zeros). One shared, tested copy is easier to keep right than two. Leads search behaves exactly as before.
   - **Example:** typing `0300-1234567` becomes `3001234567`, which matches the stored `+923001234567`.

9. **Q: Should this be one spec, or should bank accounts be separate?**
   - **A: Separate. Bank accounts are their own slice, `M3-01b-vendor-bank-accounts`.**
   - **Why:** the owner prefers smaller slices. Together they had 14 acceptance criteria, and the rule of thumb is about ten.
   - **Example:** M3-01 is built and merged first, then M3-01b adds the bank account table and routes on top.

## Implementation guardrails for Prompt B

- Keep the feature in `src/vendors/`. The only changes outside it are the ones listed under "Affected modules" in the spec: `src/app.module.ts`, the move of `phoneSearchDigits` to `src/common/phone/`, the Prisma schema and migration, tests and `openapi.json`.
- `code_number` comes from the database counter (`@default(autoincrement())`). Never calculate the next code in the app, and never accept `code` from the body.
- No duplicate check and no `409` on name or phone.
- Archive is a soft delete (`deleted_at`). Hotel and vehicle links stay.
- Never log contact names, phone numbers, the address or notes.
- State the migration `m3_01_vendors` and its impact (additive: a new enum, a new table, two empty nullable columns) before applying it.
