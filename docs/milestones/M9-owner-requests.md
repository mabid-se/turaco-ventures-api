# M9 - Owner requests (December 2026)

Status: recorded December 27th, 2026; owner answers and samples added the same day. Each item needs its own approved spec first.

**Live since December 29th, 2026:** the first web slice of M9-10 (service prices hidden) and the API's M9-10 and M9-12. Web M9-05 and
M9-06 were merged the same day, with that web slice. The second web slice of M9-10 (the plan) was merged December 31st, 2026.

This file is the same in both repos (`docs/milestones/M9-owner-requests.md`). Change both together. An item has the same
number in both repos; the API part is built first.

| ID    | Request                              | API | Web | In short                                             |
| ----- | ------------------------------------ | --- | --- | ---------------------------------------------------- |
| M9-01 | Trip cost calculator                 | Yes | Yes | New module, replaces the owner's Excel sheet         |
| M9-02 | Readable ids in addresses            | Yes | Yes | Needs both; not web only                             |
| M9-03 | Add a lead to Google Contacts        | Yes | Yes | Possible                                             |
| M9-04 | Gallery of Cloudflare photos, videos | Yes | Yes | New module; videos are new too                       |
| M9-05 | Lists show old data after a change   | -   | Yes | Bug; some causes found                               |
| M9-06 | Dialog margin on phones and tablets  | -   | Yes | One cause found                                      |
| M9-07 | Block selecting text, images, videos | -   | Yes | Possible as a deterrent, not a lock                  |
| M9-08 | Block console scripts                | -   | Yes | Not possible to block; safer alternatives below      |
| M9-09 | Hide files and API calls from tools  | Yes | Yes | Not possible to hide fully; can be reduced           |
| M9-10 | New quotation PDF design             | Yes | Yes | PDF exists, but has less than the owner's own quotes |
| M9-11 | New booking receipt PDF              | Yes | Yes | Exists with less detail; the samples are receipts    |
| M9-12 | Quotation photos, backup, long plans | Yes | -   | Found while building M9-10; live with it             |

## M9-01 Trip cost calculator

- **Request:** the owner works out trip costs in Excel and wants a module for it in the app.
- **Rule from the owner:** trips of the same length do not have to cost the same, so cost belongs to each trip, never to the
  number of days. The sheet shows it: two 2-day trips cost PKR 8,060 (Shogran) and PKR 6,920 (Sharan) a person.
- **Sample:** `api: docs/sample quotes/25 - Rate List.xlsx`, 7 trips (Naran, Hunza, Skardu, Neelum, Swat, Shogran, Sharan).

How the sheet works out a trip:

| Cost line               | How it is calculated                         |
| ----------------------- | -------------------------------------------- |
| Booking (vehicle)       | Price a day x days                           |
| Fuel                    | Total km / 5 km a litre x petrol price       |
| Tax and tolls           | One fixed amount                             |
| Food                    | Price a person a day x people x days         |
| Hotels, one line a stop | Price a person a night x people x nights     |
| Jeeps                   | Price a jeep x jeeps                         |
| BBQ and bonfire, others | Price a person x people, or one fixed amount |
| **Cost a person**       | Total / paying people (usually 21)           |
| Extra from Lahore       | Extra km as fuel, plus a fixed amount        |

- **Wanted from this:** the same lines for each trip, more than one version of a trip (the sheet keeps several side by side),
  separate Islamabad and Lahore results, a place for other companies' prices, and the final selling price.
- **Two people counts:** some versions feed 24 or 25 people but divide by 21, so staff and paying guests must be separate numbers.
- **Gap today:** a trip has one base price for all departure cities, but the sheet sells at one price from Islamabad and a
  higher one from Lahore.
- **Check these cells in the sheet** (the app would prevent such slips): Skardu, H/I version, Skardu hotel is charged for 7
  nights where the other version has 4; Swat says "Group of 21" but divides by 25; Sharan, H/I version, charges 3 vehicle days for a
  2-day trip.
- **Decided (owner, December 27th, 2026):** the app never rounds or sets a price by itself. The owner sets each trip's selling
  price. (In the sheet, "23,200 => 25,000" is a cost of about 23,200 sold at 25,000.)
- **Decided (owner, December 27th, 2026):** the calculator shows the exact cost a person. The owner types the selling price beside it, and the app shows the
  profit a person. The trip's price changes only when the owner presses a button such as "Use this price".
- **Decided (owner, December 27th, 2026):** only the super admin sees and edits costs.
- **API part:** merged December 31st, 2026 (`api: docs/specs/M9-01-trip-cost-calculator.spec.md`, pull request #109).
- **Web part:** spec approved December 31st, 2026 (`web: docs/specs/M9-01-trip-cost-calculator.spec.md`). A mockup comes before the code.

## M9-02 Readable ids in addresses

- **Request:** no ids like `6124bc8a-4ab3-407d-8f96-a40111321c06` for destinations, trips and other things.
- **Decision: both API and web.** The web builds the address, but the API only finds a record by its long id today.
- **Approach:** keep the long id inside the database and use a readable one in addresses. No data is lost or renumbered.

| Item                      | Readable id today                             | Needed                        |
| ------------------------- | --------------------------------------------- | ----------------------------- |
| Destination, trip         | Yes, a slug (`hunza`)                         | Use it in admin addresses too |
| Lead, quotation, vendor   | Yes (`TV 2611.58`, `QT-2026-0001`, `TVN-001`) | Use it in addresses           |
| Hotel, vehicle            | No                                            | Add a slug                    |
| Trip run, booking request | No                                            | Add a short number            |

- Public destination and trip pages already use slugs. Old addresses with the long id must keep working.
- Readable ids are easy to guess, so the ownership checks stay on every request.

## M9-03 Add a lead to Google Contacts

- **Request:** when a lead is recorded, by the customer or by staff, offer "Add to Google Contacts".
- **Answer:** possible. Google has an official service for it (People API).
- **Decided (owner, December 27th, 2026):** contacts are saved to one company Google account. It will be a free personal Google
  account in the Turaco business name, to avoid costs. The owner provides it when this item starts.
- **Decided (owner, December 27th, 2026):** a contact is added only when staff press "Add to Google Contacts" on the lead page, never
  automatically. It works for both kinds of lead. Website visitors never see it.
- **Decided (owner, December 27th, 2026):** if the person is already in Google Contacts, the lead page shows a small, good-looking card with
  the contact's information instead of adding them again.
- **Decided (owner, December 27th, 2026):** how the card works:
  - It shows "In Google Contacts", the name, phone and email, and an "Open in Google Contacts" link.
  - If the lead's details differ from the contact, it shows both and offers "Update contact". Nothing in Google changes without that click.
  - The app looks for the phone number in Google when staff press the button, then remembers the match. The card then shows on every
    lead with that phone number.
- **Is the "Open in Google Contacts" link safe?** Yes, if the company Google password stays private. The link holds only a contact
  number, no name, phone or email, and Google shows the contact only to someone signed in to the company account. Anyone who
  is signed in there can see all its contacts, and its email too.
- **Decided (owner, December 27th, 2026):** only the super admin sees the link. Other staff use the card, which already shows the details, so the
  password is never shared. The app's own Google access key stays on the server and never reaches the browser.
- **Setup guide:** `docs/reference/google-contacts-setup.md` (in both repos).
- **Needs:** the owner's one-time permission on that account; a check so the same phone is not added twice; a line in the
  privacy policy. If Google fails, the lead is still saved.

## M9-04 Gallery

- **Request:** manage every image and video in the owner's Cloudflare account from inside the app.
- **Today:** photos are uploaded from each destination, trip, hotel or vehicle page (JPG, PNG or WebP, up to 5 MB). There
  is no page that lists all files, and videos are not accepted.
- **Wanted:** see all files, search and filter, upload, see where a file is used, reuse it, hide it and remove it.
- **Decided (owner, December 27th, 2026):** only the **super admin** can remove a file for good. An **admin** can only hide it.
  This is an exception to the "never delete for good" rule, for gallery files only.
- **Rules to keep:** a file in use cannot be removed. Removing asks first, because it cannot be undone. Expense receipts are in
  the same storage, so they stay hidden from roles that cannot see expenses, and cannot be removed here. The private backups are never shown.
- **Decided (owner, December 27th, 2026):** operations can view and upload, but not hide or remove. They need only their normal
  sign-in and a photo (JPG, PNG or WebP, up to 5 MB, caption optional), as on trip pages today; no Cloudflare account.
- **Decided (owner, December 27th, 2026):** videos up to 50 MB each, MP4 only. That is about 200 full-size videos in the free plan's 10 GB,
  which photos also use.
- **Decided (owner, December 31st, 2026):** hiding never changes a page; videos stay in the gallery for now; sales and accounts do not
  open it; receipts are never in it.
- **API part:** built December 31st, 2026 (`api: docs/specs/M9-04-gallery.spec.md`). The web part needs its spec.

## M9-05 Lists show old data after a change (web)

- **Request:** "Invalidates are not working properly": after a save, other screens do not refresh.
- **Checked December 27th, 2026:** every save in the web code against every screen that shows the same data, as the owner
  asked. This was done by reading the code; it is not yet confirmed in a browser.
- **How long it stays old:** most screens ask again after 30 seconds, so the problem shows when you move quickly. The rows
  marked 5 minutes last longer. Reloading the page always fixes it.

| After you save                              | These screens can still show old data                                         |
| ------------------------------------------- | ----------------------------------------------------------------------------- |
| A new quotation, or Save draft              | Quotations list                                                               |
| A destination                               | Destination pickers in the trip and hotel forms                               |
| A trip                                      | Trip pickers in quotations and trip runs; Trip filter in Leads (5 minutes)    |
| A hotel or vehicle, or its rates            | Its vendor's page; the pickers in quotations and in "Link a hotel or vehicle" |
| Photos (Edit photos)                        | The cover photo in the destination, trip, hotel and vehicle lists             |
| A vendor's name                             | Vendor pickers in the hotel and vehicle forms; the hotel and vehicle pages    |
| Linking a hotel or vehicle from a vendor    | The hotel or vehicle page and its list                                        |
| A payment, an expense or a trip run         | Reports                                                                       |
| A staff member's role, or deactivating them | "Change staff" on a trip run (5 minutes)                                      |
| Any published content                       | The public website, by timer only: 1 to 5 minutes                             |

- **No gap found:** leads (table, board, page, notes), quotation status changes and copies, booking requests, reviews, staff list and
  invites, blocked addresses, expense categories, the trip run's own tabs, and the customer's bookings, reviews and profile.
- **Not a save problem:** a change made by another person shows only when you come back to the page or reload it.
- **Wanted:** after any save, every screen that shows that data is up to date without a reload. One test for each row above.

## M9-06 Dialog margin on phones and tablets (web)

- **Request:** add some margin around dialogs on phones and tablets, because the dialog takes the entire width.
- **Corrected (owner, December 28th, 2026):** this was first recorded as "padding". It is margin: the space outside the dialog.
- **Found by reading the code:** the confirm dialog ("Archive this?") is full width with no side gap on screens up to 384 px. The
  other centred dialogs keep a 16 px gap; bottom sheets touch the edges on purpose.
- **Wanted:** every dialog has a clear gap from the screen edges, checked on phone and tablet.

## M9-07 Block selecting text, images and videos (web)

- **Request:** block all text, image and video selection in the app.
- **Possible:** turn off selection, dragging and the right-click menu on images and videos.
- **Limit:** it only discourages copying. Screenshots and browser tools still work.
- **Must keep working:** typing and selecting in form fields, the text editor, the Copy buttons, and screen readers.
- **Decided (owner, December 27th, 2026):** public website only. Not in the admin area, and not on phone numbers, emails or quotations,
  because staff and customers need to copy those.

## M9-08 Block scripts in the browser console (web)

- **Request:** stop people running scripts through the browser console.
- **Answer: not possible.** The console belongs to the visitor's browser, and no website can switch it off. Tricks that try are
  easy to get around and can break the site for real customers.
- **What protects us instead:** the API checks the role and owner on every request, so a console script can do no more than the
  signed-in person already may.
- **Can be added:** a browser rule (Content Security Policy) that blocks harmful scripts injected from other sites, and a
  check that our own code prints nothing in the live console.

## M9-09 Hide files and API addresses from browser tools

- **Request:** no content file and no API endpoint visible in the Network or Console tab.
- **Answer: not possible to hide fully.** The browser must download a photo or call an address to show it, and it lists
  everything it downloads.
- **Already in place:** the API's documentation page is off in production; the readable source code is not published; signed-in
  calls go through the website's own address; every private request needs a sign-in and the right role.
- **Can be reduced:** load more public content on the server; send the remaining direct public API calls through the website's
  address; serve photos from our own domain once there is one.
- **To check:** receipt photos are in publicly readable storage, protected only by a long random address. Decide whether they
  should need a sign-in.
- **Decided (owner, December 31st, 2026):** yes. Receipts move to a private bucket and open with a 5-minute link for staff who may see
  the expense. API part built the same day (`api: docs/specs/M9-09-private-receipts.spec.md`). The web part needs its spec.

## M9-10 New quotation PDF design

- **Request:** check that quotations can be exported from the app, and redesign them, because the format is outdated.
- **Answer: yes, they export today.** Staff download a PDF from Quotation → Share, and customers from My quotes. It has
  the logo, number, dates, customer, services with prices, total, notes and terms.
- **But it has less than the owner's own quotes** (`api: docs/sample quotes/`, two PDFs):

| In the owner's quotes                                   | In the app's PDF today                      |
| ------------------------------------------------------- | ------------------------------------------- |
| Title, such as "5-Days Corporate Tour to Shogran"       | No, only "Quotation QT-..."                 |
| Short welcome text                                      | No                                          |
| Day-by-day plan                                         | No, although each trip's plan is in the app |
| What is included and not included (rooms, meals, jeeps) | No, although each trip has the list         |
| Total or price a person                                 | Total only                                  |
| 50% deposit, the rest 5 days before the trip            | No                                          |
| Confirm 15 days before; prices exclude taxes            | No                                          |
| Closing words, name and phone numbers                   | Company details at the top only             |

- **Gap:** both samples are custom tours. The app can only print the plan of a saved trip, so staff need to write or change the
  day-by-day plan on the quotation itself, starting from a copy of a trip.
- **Wanted:** a modern design in the website's style, for a phone screen and for A4 print. The page customers open from the share
  link shows the same content.
- **Why automate:** the 15-day sample lists only 14 days, and one sample ends by naming Swat, which is not in its plan.
- **First step:** 2 or 3 designs for the owner to choose from, before any code.
- **Decided (owner, December 27th, 2026):** the terms on the PDF follow the website's `/terms` page, not the old samples.
  - The page says nothing about the 50% deposit, the 15-day confirmation or tax, so those sample lines are left out.
  - The PDF's cancellation line must change to match the page. The page keeps 50% for "less than 3 days, more than 24 hours"; the
    PDF says "48 hours or less", so cancelling between 48 hours and 3 days before is not covered.
- **Decided (owner, December 27th, 2026):** `/terms` is right as it is for now, so no deposit rule is added.
- **Decided (owner, December 28th, 2026):** design D, with a photo that follows the trip, destination or service. Customers see
  only the total, never service prices, on the PDF, the share link and My quotes. (The tables above show how it was before.)
- **API part: live** since December 29th, 2026 (`api: docs/specs/M9-10-quotation-pdf-design.spec.md`).
- **Web part:** two slices:
  1. Stop showing service prices on the share page and My quotes. **Live** since December 29th, 2026
     (`web: docs/specs/M9-10-hide-service-prices.spec.md`).
  2. The plan in the quotation form (title, departure city, adults, children, days, included and not included, start from a
     trip), and the same content on the share page and My quotes. Spec approved December 30th, 2026
     (`web: docs/specs/M9-10-quotation-plan.spec.md`); mockups approved and built the same day, merged December 31st, 2026
     (web pull request #101).
- **Release order:** web slice 1, then the API's M9-10 and M9-12 together (all live), then web slice 2 (merged).

## M9-11 New booking receipt PDF

- **Request:** check that invoices can be exported, and redesign them.
- **Answer: receipts yes, invoices no.** The two samples in `api: docs/sample invoices/` are titled "Booking receipt". The app
  makes a receipt PDF for each payment (staff: trip run → Payments; customer: My payments). It has no invoice.

| In the owner's booking receipt                  | In the app's receipt today                               |
| ----------------------------------------------- | -------------------------------------------------------- |
| Receipt number, date, method, reference, amount | Yes                                                      |
| Trip name, total, paid so far, balance          | Yes (total and balance need a quotation on the trip run) |
| Customer's phone, city, customer number         | Name only; the app has no customer number                |
| Trip details and what is included               | No                                                       |
| Number of adults and children                   | No                                                       |
| Several payments on one receipt                 | No, one receipt for each payment                         |
| Sales tax line                                  | No                                                       |
| Signature and stamp                             | No, it says no signature is needed                       |

- **Difference:** a receipt proves money was received. An invoice asks for money before it is paid.
- **Wanted:** the receipt with the missing details, in the same new design as M9-10. All figures come from the app, so they always
  agree (one sample says 11 adults and 4 kids in the text, but 5 adults and 1 child in the table).
- **What the samples are:** receipts, not invoices. Both are titled "Booking receipt", have a receipt number and show money already
  received. They also show the balance still to pay. So the booking receipt is redesigned, and no separate invoice is planned.
- **Decided (owner, December 27th, 2026):**
  - "Profession" stays as an optional field. It is printed only if the customer is happy to share it.
  - The signature and stamp stay. The receipt shows stamp design B with the owner's signature on its line. The physical stamp is
    design B without the signature: `docs/design/stamp/stamp-b-signature-black.svg`.
  - The signed files are private and only on the owner's computer (`docs/signatures/`, not in git). Where the app keeps them is
    decided in the spec.
  - The sales tax line is left out, as it is 0 on both samples.
- **API part: live** since December 30th, 2026 (`api: docs/specs/M9-11-booking-receipt-pdf.spec.md`), with the signed stamp. The table
  above shows how it was before. The receipt download in the web app needs no change.
- **Web part:** one slice, `M9-11-lead-profession`, built December 31st, 2026 (`web: docs/specs/M9-11-lead-profession.spec.md`),
  not merged yet.
  - Sync `openapi.json` and generate the client.
  - Staff lead form (add and edit): an optional "Profession" field, up to 80 characters; emptying it removes the saved value.
  - Lead page: show the profession with the customer's other details when there is one.
  - The website's public forms never ask for it.
  - Until it is live, staff cannot enter a profession, so receipts leave that line out.

## M9-12 Quotation photos, backup and long plans in production (API)

- **Live** since December 29th, 2026, together with the API's M9-10. The points below show how it was before.
- **Found while building M9-10** (December 28th, 2026). Spec: `api: docs/specs/M9-12-quotation-production-readiness.spec.md`.
- **Photos:** the production install leaves out a part of the photo package `sharp`, so every PDF there would show the default photo.
- **Backup:** the nightly check must know the two new tables, or it may report a false failure.
- **Long plans:** the API refuses requests over 100 KB, so the longest allowed plan cannot be saved.
- Docker and Render stay as they are: nothing new to set up or pay for.

## Suggested order

M9-05 and M9-06 first (small, and they get in the way of testing), then M9-10 with M9-12, M9-11 (same design as M9-10), M9-01, M9-02, M9-04,
M9-03, M9-07, and M9-08 with M9-09.

## Sample files

The samples are only in the API repo. They hold real customers' names, phone numbers and payment references, and the company's
costs. The owner agreed to commit them (December 27th, 2026). Keep the repo private while they are in it.
