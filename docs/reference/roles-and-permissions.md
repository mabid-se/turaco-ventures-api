<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 7. Roles and permissions

Legend: C = create, R = read, U = update, D = archive/delete, - = no access.

| Feature                               | super_admin     | admin                         | sales                                         | operations                                                  | accounts | customer                            |
| ------------------------------------- | --------------- | ----------------------------- | --------------------------------------------- | ----------------------------------------------------------- | -------- | ----------------------------------- |
| Staff and roles                       | CRUD            | -                             | -                                             | -                                                           | -        | -                                   |
| Destinations, trips, hotels, vehicles | CRUD            | CRUD (M4-12)                  | R                                             | CRUD                                                        | R        | -                                   |
| Vendors and rates                     | CRUD            | R vendors; CRUD rates (M4-12) | R                                             | CRUD                                                        | R        | -                                   |
| Vendor bank accounts                  | RU              | -                             | -                                             | R                                                           | RU       | -                                   |
| Leads                                 | CRUD, assigns   | CRUD, assigns                 | CRUD on leads assigned to them; cannot assign | -                                                           | -        | -                                   |
| Quotations                            | CRUD            | CRUD                          | CRUD on quotations of leads assigned to them  | R                                                           | R        | R (own only)                        |
| Booking requests                      | CRUD            | CRU                           | CRU                                           | CRU                                                         | R        | CR (own only)                       |
| Reviews                               | CRUD (moderate) | RU (moderate)                 | RU (moderate)                                 | R                                                           | -        | CR (own); U and D own while pending |
| Trip runs                             | CRUD            | R                             | R                                             | CRUD                                                        | R        | -                                   |
| Expenses                              | CRUD            | R                             | -                                             | CRU on runs assigned to them; U own entries only; no delete | CRUD     | -                                   |
| Payments                              | CRUD            | R                             | R on runs from their own leads' quotations    | -                                                           | CRUD     | R (own only)                        |
| Reports                               | R               | R                             | -                                             | R (trip summary of runs assigned to them)                   | R        | -                                   |
| Audit log                             | R               | R                             | -                                             | -                                                           | -        | -                                   |
| Trip costs (M9-01)                    | CRUD            | -                             | -                                             | -                                                           | -        | -                                   |

Owner decision of December 27th, 2026 (M9-01): the trip cost calculator (`trip-costs:*`) is for `super_admin` only. No other route, PDF or public page returns a cost.

Owner decision of December 31st, 2026 (M9-03): `super_admin`, `admin` and `sales` (their own leads) can see a lead's Google contact, add it and update it (`google-contacts:read`, `:update`). Only `super_admin` gets the link into Google (`google-contacts:link`).

Owner decisions of December 27th and 31st, 2026 (M9-04): `super_admin`, `admin` and `operations` open the gallery and upload (`media:read`, `:create`). Only `super_admin` and `admin` hide a file and see hidden ones (`media:hide`), and only `super_admin` removes a file for good (`media:delete`). Expense receipts are never in the gallery.

Owner decision of December 31st, 2026 (M9-09): a receipt photo opens, with a 5-minute link, for whoever may open its expense (`expenses:read`; operations only on their own runs).

Owner decision of December 30th, 2026 (M9-11): only `super_admin` and `admin` can open the signed stamp (`receipt-stamp:read`, a 5-minute link). Everyone who may download a receipt gets it with the stamp printed.

Owner decisions of November 9th, 2026: operations has no access to payments (decision 29), and the vendor `cost_price` on rates is `super_admin` only, although sales and accounts read rates and operations edits them (decision 30).

Owner decision of November 15th, 2026 (decision 33, M3-01b): vendor bank accounts have their own permission pair. `vendor-bank-accounts:read` is for `super_admin`, `operations` and `accounts`, and `vendor-bank-accounts:update` only for `super_admin` and `accounts`, because changing where money is sent is a fraud risk. Sales never sees a vendor's bank accounts.

Owner decision of November 16th, 2026 (decision 32): the `admin` role is an office manager without the owner's powers. Only `super_admin` invites staff or changes a role, including making someone an `admin`; staff accounts still come only from invites. `sales` sees a lead (and its quotations) only while it is assigned to them: another person's lead answers `404`, and `sales` cannot change an assignee (`403`). A lead created by `sales` is assigned to its creator. `operations` and `accounts` get `403` on every lead route. Assignees are `sales`, `admin` and `super_admin`.

This is an assumption. Keep the rules in ONE file (`permissions.ts`) so changing them later is easy.
