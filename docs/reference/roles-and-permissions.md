<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 7. Roles and permissions

Legend: C = create, R = read, U = update, D = archive/delete, - = no access.

| Feature                               | super_admin     | sales         | operations                   | accounts | customer                            |
| ------------------------------------- | --------------- | ------------- | ---------------------------- | -------- | ----------------------------------- |
| Staff and roles                       | CRUD            | -             | -                            | -        | -                                   |
| Destinations, trips, hotels, vehicles | CRUD            | R             | CRUD                         | R        | -                                   |
| Vendors and rates                     | CRUD            | R             | CRUD                         | R        | -                                   |
| Vendor bank accounts                  | RU              | -             | R                            | RU       | -                                   |
| Leads                                 | CRUD            | CRUD          | R                            | R        | -                                   |
| Quotations                            | CRUD            | CRUD          | R                            | R        | R (own only)                        |
| Booking requests                      | CRUD            | CRU           | CRU                          | R        | CR (own only)                       |
| Reviews                               | CRUD (moderate) | RU (moderate) | R                            | -        | CR (own); U and D own while pending |
| Trip runs                             | CRUD            | R             | CRUD                         | R        | -                                   |
| Expenses                              | CRUD            | -             | CRU (own entries; no delete) | CRUD     | -                                   |
| Payments                              | CRUD            | R             | -                            | CRUD     | R (own only)                        |
| Reports                               | R               | -             | R (trip level)               | R        | -                                   |
| Audit log                             | R               | -             | -                            | -        | -                                   |

Owner decisions of November 9th, 2026: operations has no access to payments (decision 29), and the vendor `cost_price` on rates is `super_admin` only, although sales and accounts read rates and operations edits them (decision 30).

Owner decision of November 15th, 2026 (M3-01b): vendor bank accounts have their own permission pair. `vendor-bank-accounts:read` is for `super_admin`, `operations` and `accounts`, and `vendor-bank-accounts:update` only for `super_admin` and `accounts`, because changing where money is sent is a fraud risk. Sales never sees a vendor's bank accounts.

This is an assumption. Keep the rules in ONE file (`permissions.ts`) so changing them later is easy.
