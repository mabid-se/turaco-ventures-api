# M9-01 Trip cost calculator: notes

Drafted December 30th, 2026, from `docs/sample quotes/25 - Rate List.xlsx`. Every formula in its 7 tabs was read.
Decided before this spec (owner, December 27th, 2026): `shared: milestones/M9-owner-requests.md`, M9-01.

## Slips in the sheet

The first three are already in the milestone. The others were found while drafting.

| Tab and version      | Cell          | What is wrong                                                              | Effect                                        |
| -------------------- | ------------- | -------------------------------------------------------------------------- | --------------------------------------------- |
| Skardu, H/I          | I39, I62      | Skardu hotel for 7 nights; the version beside it has 4                     | Cost too high                                 |
| Swat, second block   | F35, G35      | Says "Group of 21", divides by 25                                          | Cost too low if 21 pay                        |
| Sharan, H/I          | I4            | 3 vehicle days on a 2-day trip                                             | Cost too high                                 |
| **Skardu, May 2025** | F10           | Skardu hotel for 1 night; older versions have 4. Nights add up to 3, not 6 | 30,010 a person would be 35,431 with 4 nights |
| Shogran              | E6, F6        | Tax is typed as 5,000 but counted as 4,000                                 | 8,060 a person would be 8,108                 |
| Skardu, H/I (third)  | H64, I64      | Jeep price is typed as 5,000 but counted as 4,000                          | Cost too low by 3,000 in total                |
| Neelum, H/I          | I37           | Lahore extra has no fixed amount; the version beside it adds 3,000         | Lahore cost may be too low                    |
| Naran, first         | A16           | Adds a cost a person to a total, then divides by 21                        | 2,458 means nothing                           |
| Hunza                | F12           | BBQ for 23 people where food is for 24                                     | Small; the app offers 24 or 21                |
| Naran, Hunza, Swat   | E15, F17, F16 | The Lahore extra uses another petrol price than the trip's own fuel        | Q8                                            |

The app prevents these because one number is typed once: days, people, petrol price, and each line's price.
Wrong hotel nights cannot be prevented, only warned about (Q4).

## The AC-1 example

Neelum, first block: 42,000 + 28,560 + 7,500 + 94,500 + 18,900 + 18,900 + 19,000 + 13,650 = 243,010. Divided by 21: 11,571.90.
Lahore: 800 km / 5 x 255 + 8,000 = 48,800, so 291,810 / 21 = 13,895.71. The fuel price is 255 in both, so the app gives the sheet's own result.

## Reasons

- **Fuel** can come out as part of a rupee, so its line is set to the nearest rupee. All other lines are whole already.
- **Cost a person** is rounded only when shown, after the division. Profit is the selling price minus that shown cost, so the screen always adds up.
- **Results are not stored**, so they can never disagree with the lines.
- **Preview on the server**, as for quotations: the same code works out what is shown while typing and what is saved.
- **Own routes instead of the trip's**, so a cost cannot slip into a trip response that other staff can read.
- **No audit entry.** The audit log is readable by admins. Changing a trip's price on its edit form is not audited today either.
- **City names** are typed, as on trips. The trip's own list of departure cities can fill them in on the web.

## The questions as asked

Answered December 30th, 2026: "keep suggestions approved", so A for all eight.

Q1 Lahore price. The sheet sells Neelum at 13,500 from Islamabad and 15,000 from Lahore, but a trip has one price.
A: the owner picks which city's price becomes the trip's price; the other stays in the calculator. B: a trip gets a price for each city, on the website and in quotations too.
Recommended: A now, and B as its own slice, because it changes the website and quotations.

Q2 Exact cost. Hunza costs 33,281.43 a person. A: show 33,281 (nearest rupee, never to hundreds). B: show 33,281.43.
Recommended: A, because all money in the app is whole rupees.

Q3 Who a line is for. In the sheet, food is for 24 people but the BBQ is sometimes for 21.
A: every line counts guests and staff, and can be switched to "paying guests only". B: every line always counts everyone. Recommended: A.

Q4 Nights that do not add up. Skardu, H/I version, has 9 hotel nights on a 7-day trip. A: warn, but save. B: refuse to save.
Recommended: A, because a night on the road has no hotel.

Q5 Custom tours, such as "5-Days Corporate Tour to Shogran". A: the calculator is only for trips in the app. B: also for a quotation without a trip.
Recommended: A now; the sheet has only trips. B can be a later slice.

Q6 Other companies' prices. A: one list for each trip. B: a list for each version, to keep old years. Recommended: A; the note can hold the date.

Q7 The old sheet. A: the owner types in the versions still in use. B: the agent imports all 7 trips once.
Recommended: A. Many versions are from 2022 to 2024, and some have mistakes (see the notes).

Q8 Petrol price. The sheet's Hunza trip uses 270 a litre for the trip but 260 for the extra Lahore km.
A: one petrol price for each version. B: a separate one for each city. Recommended: A. Hunza from Lahore then costs 35,672 instead of 35,596.
