# Full test flow: every role, every module

One story from start to finish: we add a trip, a customer asks for it, we quote it, run it and get paid. Every role
and every module is used at least once. No technical knowledge needed.

This file is the same in both repos (`docs/reference/full-test-flow.md`). Change both together. Written December 27th, 2026.

## Before you start

- **Where:** use the test website if you have one. On the live website, quotation (QT) and receipt (RC) numbers you use
  are gone for good, and published test items are visible to visitors until you archive them.
- **You need:** the super admin sign-in, and 5 email addresses you can open (4 staff, 1 customer).
- **Tip:** use a separate browser profile or private window for each person, so you can stay signed in as all of them.
- **Names:** start every test name with `TEST`, so it is easy to find and archive later.
- **How to mark:** tick the box if you see the **Pass** result. If not, note the step number, what you saw, and a screenshot.
- Do the parts in order. Later parts use what earlier parts made.

| Person     | Role          | What they do in this test                        |
| ---------- | ------------- | ------------------------------------------------ |
| Owner      | Super admin   | Invites staff, sets cost prices, checks security |
| Manager    | Admin         | Assigns leads, publishes reviews                 |
| Seller     | Sales         | Quotes the customer                              |
| Trip lead  | Operations    | Adds trips and hotels, runs the trip             |
| Accountant | Accounts      | Records payments, checks reports                 |
| Customer   | Customer      | Asks, books, pays, reviews                       |
| Visitor    | Not signed in | Looks around and asks for a quote                |

## Part 1. Owner: add the team

- [ ] **1.1** Sign in as the owner. **Pass:** the Dashboard opens.
- [ ] **1.2** Staff → **Invite staff**. Enter an email, pick **Admin**, press **Send invite**. Repeat for **Sales**,
      **Operations** and **Accounts**. **Pass:** all 4 show under Invites.
- [ ] **1.3** Open each invite email, set a name and password, and sign in. **Pass:** each person lands on the Dashboard.
- [ ] **1.4** Compare each person's menu with this table. **Pass:** ticked items show, the others do not.

| Menu item                               | Owner | Admin | Sales | Operations | Accounts |
| --------------------------------------- | ----- | ----- | ----- | ---------- | -------- |
| Dashboard, Quotations, Booking requests | ✓     | ✓     | ✓     | ✓          | ✓        |
| Destinations, Trips, Hotels, Transport  | ✓     | ✓     | ✓     | ✓          | ✓        |
| Vendors, Trip runs                      | ✓     | ✓     | ✓     | ✓          | ✓        |
| Leads                                   | ✓     | ✓     | ✓     | -          | -        |
| Reviews                                 | ✓     | ✓     | ✓     | ✓          | -        |
| Reports                                 | ✓     | ✓     | -     | -          | ✓        |
| Visitors, Blocked addresses             | ✓     | ✓     | -     | -          | -        |
| Staff                                   | ✓     | -     | -     | -          | -        |

## Part 2. Operations: add what we sell

- [ ] **2.1 Vendor.** Vendors → **Add vendor**: name `TEST Vendor`, a type, a phone. **Pass:** "Vendor added".
- [ ] **2.2 Destination.** Destinations → **Add destination**: name `TEST Valley`, region, summary, description, one
      photo. Then **Edit details** → turn on **Published** → **Save**. **Pass:** "Details saved" and **View on website** shows.
- [ ] **2.3 Attraction.** On the same page: **Edit attractions** → **Add attraction** → **Done** → **Save attractions**.
      **Pass:** "Attractions saved".
- [ ] **2.4 Hotel.** Hotels → **Add hotel**: `TEST Hotel`, destination `TEST Valley`, vendor `TEST Vendor`, an address.
      **Pass:** "Hotel added".
- [ ] **2.5 Room and price.** **Add room type** `Deluxe double`. Open it → **Add rate** → `9500`, no dates → **Save rate**.
      **Pass:** it reads PKR 9,500 a night, always.
- [ ] **2.6 Dates that clash.** **Add rate** `12000` for June 1st to June 30th next year. Then add another for June 15th
      to July 15th. **Pass:** the first saves; the second is refused with a clear message.
- [ ] **2.7 Publish the hotel.** **Edit details** → turn on **Published** and **Show price publicly** → **Save**.
- [ ] **2.8 Vehicle.** Transport → **Add vehicle**: `TEST Hiace`, 12 seats. **Add day rate** `12000`. Publish it and show
      its price. **Pass:** "Rate saved" and "Details saved".
- [ ] **2.9 Trip.** Trips → **Add trip**: `TEST Trip`, category Families, destination `TEST Valley`, 5 days, base price
      `20000`, departure city Islamabad, a description, one photo. **Pass:** "Trip added".
- [ ] **2.10 Itinerary.** **Edit itinerary** → **Add day** 5 times → **Save itinerary**. **Pass:** "5 of 5 days", then
      "Itinerary saved".
- [ ] **2.11 Included.** **Edit included and not included**: add one line to each → **Save inclusions**.
      **Pass:** "Inclusions saved".
- [ ] **2.12 Departures.** **Add departure** twice: two dates next month, 20 seats each. **Pass:** both show in the list.
- [ ] **2.13 Publish the trip.** **Edit details** → turn on **Published** and **Show price publicly** → **Save**.
      **Pass:** "Details saved".
- [ ] **2.14 Added by.** In the Trips list, filter **Added by** with this person's name. **Pass:** `TEST Trip` shows.

## Part 3. Prices and rules between roles

- [ ] **3.1** Owner: open the `TEST Hotel` rate, set **Cost price** `7000`, save. **Pass:** "Rate saved".
- [ ] **3.2** Admin, Sales, Operations and Accounts: open `TEST Hotel`. **Pass:** nobody sees a cost price.
- [ ] **3.3** Admin: change the `TEST Hotel` address and save. **Pass:** it saves.
- [ ] **3.4** Sales and Accounts: open `TEST Trip`. **Pass:** it says "Read only" and has no Edit button.
- [ ] **3.5** Accounts: open `TEST Vendor` → bank accounts → **Add account or wallet** → **Save accounts**.
      **Pass:** "Bank accounts saved".
- [ ] **3.6** Operations: open `TEST Vendor`. **Pass:** the bank account shows but cannot be changed.
- [ ] **3.7** Admin and Sales: open `TEST Vendor`. **Pass:** no bank accounts are shown.

## Part 4. Visitor: look around and ask for a quote

Do not sign in. No waiting is needed: the website shows a saved change the next time a page is opened.

- [ ] **4.1** Open Home, Destinations, Trips, Hotels, Transport, About, Contact, Privacy and Terms.
      **Pass:** each page opens with no error.
- [ ] **4.2** Open `TEST Valley` and `TEST Trip`. **Pass:** photo, price PKR 20,000, 5 days, included list and both
      departures show.
- [ ] **4.3** Try one filter on Trips and one on Destinations. **Pass:** the list changes to match.
- [ ] **4.4 Quote.** On `TEST Trip` ask for a quote: 2 adults, first departure, name `TEST Customer`, a phone, the
      customer's email, city, WhatsApp. Send. **Pass:** "Thank you, we have your request".
- [ ] **4.5** Send exactly the same request again. **Pass:** "We already have this request".
- [ ] **4.6 Contact form.** Contact → send a message as `TEST Message` with a different phone.
      **Pass:** "Thank you, we have your message".

## Part 5. Customer: make an account

- [ ] **5.1** **Sign in** → **Sign up** with the same email as 4.4. Open the email and verify. **Pass:** "Your email is verified".
- [ ] **5.2** Sign in → Profile: add the phone from 4.4 and a city, save. **Pass:** "Details saved".
- [ ] **5.3** Sign out → **Forgot your password?** → follow the email → set a new password. **Pass:** you can sign in with it.
- [ ] **5.4** If Google or Facebook sign-in is offered, try it with another account. **Pass:** you are signed in.
- [ ] **5.5** Type `/admin` after the website address. **Pass:** "You do not have access to this page".

## Part 6. Admin and Sales: handle the lead

- [ ] **6.1** Sales: open Leads. **Pass:** `TEST Customer` is **not** there yet (it is not assigned to them).
- [ ] **6.2** Admin: open Leads. **Pass:** `TEST Customer` and `TEST Message` are both there, status New.
- [ ] **6.3** Admin: open `TEST Customer`, set **Assigned to** the sales person, save. **Pass:** "Lead updated".
- [ ] **6.4** Sales: reload Leads. **Pass:** `TEST Customer` shows now.
- [ ] **6.5** Sales: open it → write a note → **Add note**. Change the status to **In discussion** and save.
      **Pass:** both show in the history.
- [ ] **6.6** Sales: under **Matching customer accounts** press **Link to this account**. **Pass:** it is linked.
- [ ] **6.7** Sales: **Add lead** by hand: `TEST Walk-in`, a phone, source Walk-in. **Pass:** it is saved and assigned to them.
- [ ] **6.8** Sales: switch the leads page to **Board** and move `TEST Walk-in` to another status.
      **Pass:** the new status is still there after a reload.
- [ ] **6.9** Sales: open `TEST Customer` → **Edit details** → Profession `Teacher`, save.
      **Pass:** the Contact card shows Profession: Teacher (the receipt in 10.2 prints it too).

## Part 7. Sales: make and send the quotation

- [ ] **7.1** On `TEST Customer` press **Create quotation**. In Services keep one Trip (`TEST Trip`, 2 adults) and add a
      Hotel (`TEST Hotel`, Deluxe double, 1 room, 2 nights). In Discount enter `4000`.
      **Pass:** total is **PKR 55,000** (40,000 + 19,000 - 4,000).
      Then open **Plan**, choose `TEST Trip` and press **Copy the trip**. **Pass:** the title, departure city, days and lists
      fill in, and the total does not change. Add a day `TEST Day` with a line that starts with `- `, and one Not included line.
- [ ] **7.2** Press **Create quotation**. **Pass:** it gets a number like QT-2026-0001. Write it down.
- [ ] **7.3** Customer: open **My quotes**. **Pass:** the quotation is not there (still a draft).
- [ ] **7.4** **Share** → **Download PDF**. **Pass:** the photo header, number, guest, valid until date, the
      title, days, included and not included lines of the plan, the total and the terms show, with no service prices.
- [ ] **7.5** **Share** → **Share link** → **Create link** → **Copy**. Open it in a private window. **Pass:** the quote opens
      without signing in. It shows the same plan as the PDF, with `TEST Day`, and one total, PKR 55,000: no service price, quantity, subtotal or discount.
- [ ] **7.6** **Share** → **Share link** → **Make a new link**. Open the old link again. **Pass:** the old link no longer opens.
- [ ] **7.7** **Share** → **WhatsApp text**. **Pass:** English and Urdu text show and can be copied.
- [ ] **7.8** **Mark as sent**. **Pass:** it is marked as sent; Customer now sees it in **My quotes**.
- [ ] **7.9** Operations: change the `TEST Hotel` rate from `9500` to `11000`. Sales: reopen the quotation.
      **Pass:** the total is still PKR 55,000.
- [ ] **7.10** Sales: **Duplicate**. **Pass:** a new draft opens with a new number and the same plan. Leave it as a draft.
- [ ] **7.11** On the first quotation press **Mark accepted**. **Pass:** the status is Accepted, and Customer sees the trip
      in **My trips**, day by day.
- [ ] **7.12** Operations and Accounts: open the quotation. **Pass:** they can read it but not change it.

## Part 8. Customer booking request

- [ ] **8.1** Customer: on `TEST Trip` press **Request booking**, pick a date, send. **Pass:** "We got your request", and it
      is Pending in **My bookings**.
- [ ] **8.2** Send the same request again. **Pass:** it is refused, because one is already pending.
- [ ] **8.3** Accounts: open Booking requests. **Pass:** the request can be read, with no Confirm button.
- [ ] **8.4** Sales: open it → **Link a quotation** (the first one) → **Confirm request**.
      **Pass:** "Request confirmed"; Customer sees Confirmed.
- [ ] **8.5** Customer: request `TEST Hotel`. Operations: **Cancel request** with a reason.
      **Pass:** Customer sees Cancelled and the reason.
- [ ] **8.6** Customer: request `TEST Hiace`, then cancel it yourself. **Pass:** it shows as cancelled.

## Part 9. Operations: run the trip

- [ ] **9.1** Trip runs → **New trip run** → **An accepted quotation** → pick the number from 7.2 → **Create trip run**.
      **Pass:** "Trip run created", status Planned, this person is on the staff list.
- [ ] **9.2** **Change status** → **Mark as ongoing**. **Pass:** the status is Ongoing.
- [ ] **9.3** **Add expense**: `4500`, **Fuel**, with a receipt photo. **Pass:** "Expense saved" and the photo opens.
- [ ] **9.4** **Add expense**: `6000`, **Meals**. **Pass:** spent is PKR 10,500.
- [ ] **9.5** Look for a **Payments** tab. **Pass:** there is none (operations never sees payments).
- [ ] **9.6** On your phone, open the trip run and add an expense of `500`. **Pass:** spent is PKR 11,000.
- [ ] **9.7** Owner: start a second run **From scratch**, `TEST Other run`, with nobody on the staff.
      Operations: open it. **Pass:** "You are not assigned to this trip run" shows for its expenses.

## Part 10. Accounts: money

- [ ] **10.1** Open the first trip run → **Payments** → **Record payment**: `30000`, cash. **Pass:** "Payment recorded" with a
      number like RC-2026-0001; balance due is **PKR 25,000**.
- [ ] **10.2** Download the receipt. **Pass:** the PDF shows the trip, amount, paid so far and balance due.
- [ ] **10.3** Open the payment's WhatsApp text. **Pass:** the amount and receipt number are right.
- [ ] **10.4** Expenses → archive the `500` expense. **Pass:** "Expense archived"; spent is PKR 10,500 again.
- [ ] **10.5** Expenses → **Manage categories** → add `TEST Category`. **Pass:** it is in the list. Turn it off after.
- [ ] **10.6** Overview. **Pass:** expected 55,000, received 30,000, spent 10,500, profit 19,500, expected profit 44,500.
- [ ] **10.7** Reports → pick dates that include the trip's start. **Pass:** the run shows the same figures.
      **Download CSV** opens in Excel.
- [ ] **10.8** Sales: open the trip run. **Pass:** payments can be read; there are no expenses and no profit.
- [ ] **10.9** Admin: open the trip run. **Pass:** payments and expenses can be read, not changed.
- [ ] **10.10** Customer: open **My payments**. **Pass:** the PKR 30,000 payment shows and its receipt downloads.
- [ ] **10.11** Operations: **Change status** → **Mark as completed**. **Pass:** the status is Completed and cannot change again.

## Part 11. Reviews

- [ ] **11.1** Customer: **My reviews** → **Write a review** for `TEST Trip`, 5 stars. **Pass:** it is Pending and does not show on
      the trip page.
- [ ] **11.2** Operations: open Reviews. **Pass:** it can be read, with no Publish button.
- [ ] **11.3** Admin: open the review → **Publish** → **Feature on the home page**. **Pass:** it shows on the trip page and on the
      home page as soon as they are opened again.
- [ ] **11.4** Customer: try to edit it. **Pass:** published reviews cannot be changed.
- [ ] **11.5** Customer: write a review with no trip. Sales: **Reject** it with a reason. **Pass:** the customer sees the reason.

## Part 12. Privacy, visitors and security

- [ ] **12.1** Customer: open the quote in **My quotes** and copy the address. Sign in as a **different** customer and open it.
      **Pass:** it does not open.
- [ ] **12.2** Admin: open Visitors. **Pass:** today's visits show.
- [ ] **12.3** Admin: Blocked addresses → **Block an address** → `203.0.113.50`, reason `TEST` → **Block**. Then **Unblock** it.
      **Pass:** both work. Never enter your own address: it locks you out.
- [ ] **12.4** Owner: Staff → **Change role** of the sales person to Operations, then back to Sales. **Pass:** their menu changes
      after a reload, both times.
- [ ] **12.5** Owner: **Deactivate** the sales person. **Pass:** they are signed out and cannot sign in. Then **Reactivate**.
- [ ] **12.6** Admin: type `/admin/staff` in the address. **Pass:** access is refused.
- [ ] **12.7** Owner: Dashboard. **Pass:** the leads and figures match what you did today.

There is no Audit log page yet, so it is not in this test.

## Part 13. Phone and tablet

- [ ] **13.1** Repeat 4.2, 4.4, 8.1 and 9.3 on a phone. **Pass:** nothing is cut off and nothing scrolls sideways.
- [ ] **13.2** Switch **Dark mode** on. **Pass:** all text is readable.

## Part 14. Clean up

- [ ] **14.1** Archive both trip runs, then `TEST Trip`, `TEST Hotel`, `TEST Hiace`, `TEST Valley`, `TEST Vendor` and the three
      TEST leads. **Pass:** they leave the Active lists; the website no longer shows them when its pages are opened again.
- [ ] **14.2** Owner: reject the published TEST review, if the button is offered; otherwise tell the developer. Deactivate the test staff.
- [ ] **14.3** Quotations have no Archive button, so the TEST quotations stay in the list.

## Known problems while testing

Already recorded; no need to report them again. Details: `docs/milestones/M9-owner-requests.md`.

- A list or dropdown can show old data for a short time after a change. Reload the page before marking a step as failed (M9-05).

## Results

| Date | Tested by | Test site or live | Failed steps | Notes |
| ---- | --------- | ----------------- | ------------ | ----- |
|      |           |                   |              |       |
