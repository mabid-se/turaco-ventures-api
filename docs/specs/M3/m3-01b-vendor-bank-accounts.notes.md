# M3-01b vendor bank accounts notes

Date: November 15th, 2026
Spec: `docs/specs/M3/M3-01b-vendor-bank-accounts.spec.md`
Depends on: `docs/specs/M3/M3-01-vendors-crud.spec.md` (must be implemented first; notes in `m3-01-vendors-crud.notes.md`)
Web counterpart: the M3 vendors admin page (spec not written yet)

## Q&A decisions (owner confirmed)

1. **Q: How many bank accounts can a vendor have?**
   - **A: Several. Staff can add up to 10 per vendor.**
   - **Why:** vendors usually have more than one account, for example a personal account and a business account. Ten is plenty, and the limit keeps the list short enough to show without pages.
   - **Example:** Karim has a Meezan Bank account for the hotel and a JazzCash wallet for small payments. The first account in the list is the default one.

2. **Q: Are bank accounts stored inside the vendor, or in their own table?**
   - **A: In their own table, `vendor_bank_account`, with one row per account linked to the vendor.**
   - **Why:** each account gets its own id, so a single account can be edited or archived on its own. M6 expenses can also point to "the account we paid" later.
   - **Example:** editing Karim's Meezan account keeps its id. Removing it from the list archives that row (sets `deleted_at`) instead of deleting it.

3. **Q: How do we store JazzCash and Easypaisa wallets?**
   - **A: In the same list, with the same fields: bank name, account number, account title. There is no separate "kind" field.**
   - **Why:** the owner wanted one simple form. A wallet is just a row whose bank name is the wallet and whose account number is the wallet's mobile number.
   - **Example:** `{ "bankName": "JazzCash", "accountNumber": "0300 1234567", "accountTitle": "Karim Baig" }` is saved with the number cleaned to `03001234567`. An IBAN like `PK36 MEZN 0001 2345 6789 0123` is saved as `PK36MEZN0001234567890123`.

4. **Q: Who can see and change bank accounts?**
   - **A: Super admin, operations and accounts can see them. Only super admin and accounts can change them. Sales cannot see them.**
   - **Why:** a bank account says where the company's money goes. The common fraud is quietly changing a vendor's account number to your own, so the next payment goes to you. The usual protection is that the people who send payments (accounts) and the owner control the details. Operations may need to pay on a trip, so they can read the accounts. Sales never pay vendors.
   - **Example:**

     | Role        | See | Change |
     | ----------- | --- | ------ |
     | Super admin | yes | yes    |
     | Accounts    | yes | yes    |
     | Operations  | yes | no     |
     | Sales       | no  | no     |

     Operations can still create and edit the vendor itself (name, phones, types) in M3-01. They just cannot change where money is sent.

5. **Q: Why are bank accounts on their own routes instead of inside the vendor detail?**
   - **A: `GET` and `PUT /admin/vendors/:id/bank-accounts` have their own permissions (`vendor-bank-accounts:read` and `vendor-bank-accounts:update`).**
   - **Why:** the permission guard alone then decides who sees bank details, so no code has to hide fields by role. The vendor detail has the same shape for every staff member.
   - **Example:** a sales user opening a vendor sees name, phones and notes. A call to `/bank-accounts` answers `403 You do not have permission to do this`.

6. **Q: Should this be part of M3-01?**
   - **A: No. It is its own slice, built after M3-01.**
   - **Why:** the owner prefers smaller slices, and this one has its own table, permissions and fraud rules.
   - **Example:** M3-01 is merged first. This slice then adds the `m3_01b_vendor_bank_accounts` migration and the two routes.

## Implementation guardrails for Prompt B

- Add `vendor-bank-accounts:read` and `vendor-bank-accounts:update` only in `src/auth/permissions.ts`, with tests, and add the row to `docs/reference/roles-and-permissions.md`.
- `PUT` replaces the whole list in one transaction: update rows sent with an `id`, add rows without one, archive the rows left out. On any error nothing changes.
- Never hard delete a bank account row.
- Never log a bank name, account number, account title, branch or notes. Log only ids and counts.
- Bank accounts never appear in `GET /admin/vendors`, `GET /admin/vendors/:id` or any public route.
- State the migration `m3_01b_vendor_bank_accounts` and its impact (additive: one new empty table) before applying it.
