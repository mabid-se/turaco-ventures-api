# M5-06 Link earlier leads to a customer account

Status: implemented
Repo: api
Related spec: API `M4-01-manual-leads-and-filters`, `M4-03-quotation-crud-and-preview`, `M5-01-me-quotes`; web M5 customer account
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner)
Implemented: December 3rd, 2026
Notes: `docs/specs/M5/m5-06-link-earlier-leads-to-account.notes.md` (owner Q&A)

## Goal

Staff find the customer account that matches a lead's phone or email and link the lead and its quotations to it, so the customer sees them under `/me`. A lead sent from the website by a signed-in customer is linked on its own.

## Non-goals

- No automatic linking by phone or email: staff always confirm the match.
- No unlinking route and no moving a lead from one account to another (AC-5).
- No customer-side "claim my old quotes" button.

## Acceptance criteria

AC-1 Matches by phone or email
Given a lead with phone `+923001112233` and a customer account with the same phone
When staff call the matches route
Then the account is listed with `matchedOn: ["phone"]`; an email match (case ignored) adds `"email"`.

AC-2 Only active customers
Given matching staff accounts, deactivated accounts and active customers
When the matches route is called
Then only active `customer` accounts are listed, at most 10, best match (phone and email) first.

AC-3 Link the lead and its quotations
Given a lead with two quotations and a matching customer
When staff link the lead to that customer
Then the lead and both quotations get the customer's id, in one transaction, and the answer is `200` with the lead detail.

AC-4 History note
Given a successful link
When the lead timeline is read
Then it has one history note "Linked to customer account <name>" by the staff member.

AC-5 Already linked
Given a lead linked to customer A
When staff link it to A again, the answer is `200` and nothing changes;
when they link it to customer B, the answer is `409` (Error behavior).

AC-6 Must be a match
Given a customer whose phone and email both differ from the lead
When staff try to link the lead to them
Then the answer is `422` and nothing is saved.

AC-7 New quotations follow the lead
Given a linked lead
When staff create a new quotation for it
Then the quotation also gets the customer's id (already true since M4-03; kept by a test).

AC-8 Signed-in website request
Given a signed-in customer who sends the public quote or contact form
When the lead is saved
Then it is linked to that customer at once (requirements section 9: "If the visitor is logged in, link the lead").

## Affected modules

- `src/leads/`: two admin routes, a pure match rule in a logic file.
- `src/public/leads/`: reads the optional session to link new website leads (AC-8).

## API contract

| Method and path (operation)                                              | Request      | Responses                                                   |
| ------------------------------------------------------------------------ | ------------ | ----------------------------------------------------------- |
| `GET /api/v1/admin/leads/:id/account-matches` (`listLeadAccountMatches`) | none         | `200` `{ data: Match[] }`, `400`, `401`, `403`, `404`       |
| `POST /api/v1/admin/leads/:id/link-user` (`linkLeadToUser`)              | `{ userId }` | `200` lead detail, `400`, `401`, `403`, `404`, `409`, `422` |

- Match: `id`, `name`, `email`, `phone`, `image`, `matchedOn` (`phone`, `email` or both), `createdAt`.
- The lead detail already shows `account` (M2-04); it is filled after a link.

## Data and transaction behavior

- No migration: `lead.user_id` and `quotation.user_id` already exist.
- The link is one transaction: lead, its non-archived quotations and the history note.
- Phones are compared after the same normalising the lead form uses; emails in lower case.

## Authorization behavior

| Role                                 | Matches and link (`leads:read`, `leads:update`) |
| ------------------------------------ | ----------------------------------------------- |
| `super_admin`, `admin`               | every lead                                      |
| `sales`                              | leads assigned to them; others `404`            |
| `operations`, `accounts`, `customer` | `403`                                           |
| guest                                | `401`                                           |

## Error behavior

| Case                                   | Status | Message                                                 |
| -------------------------------------- | ------ | ------------------------------------------------------- |
| `id` or `userId` not a UUID            | `400`  | the standard validation message                         |
| Lead missing, archived or not caller's | `404`  | `Lead not found`                                        |
| User missing, not an active customer   | `404`  | `Customer not found`                                    |
| Lead linked to another account         | `409`  | `This lead is already linked to another account`        |
| Phone and email do not match           | `422`  | `This account does not match the lead's phone or email` |

## Observability behavior

A link logs the lead id, the customer id and the actor id at `log` level. Phones, emails and names are never logged.

## Assumptions

- Matching is exact after normalising; no fuzzy name matching.
- AC-8 is an M1 rule that was never built; it lives here because it uses the same link.

## Implementation notes

- The two routes have their own `lead-accounts.controller.ts`; `AdminLeadsController` is near its size limit.
- AC-8 uses a small `OptionalCustomerGuard` on the two public form routes: it reads the session and never refuses; staff and guests give `null`.
- The link is a conditional update (`userId` still empty), so two links at once cannot both win.
- No migration.

## Test evidence

Red (tests before the code): unit 1 file failed (logic module missing); HTTP 10 failed: the routes answered `404 Cannot GET/POST`, a signed-in customer's website lead had no `userId`.

Green (after the code): full run, unit 65 files, 923 tests; HTTP 54 files, 535 of 535. Lint, format check and typecheck clean; `openapi:export` only adds paths and schemas (none changed).

| AC    | Level | File                                    | Test name                                 |
| ----- | ----- | --------------------------------------- | ----------------------------------------- |
| AC-1  | unit  | `src/leads/account-match.logic.spec.ts` | `matches on phone, email or both`         |
| AC-2  | e2e   | `test/lead-account-link.e2e-spec.ts`    | `lists only active customers, best first` |
| AC-3  | e2e   | `test/lead-account-link.e2e-spec.ts`    | `links the lead and its quotations`       |
| AC-4  | e2e   | `test/lead-account-link.e2e-spec.ts`    | `adds one history note`                   |
| AC-5  | e2e   | `test/lead-account-link.e2e-spec.ts`    | `same account 200, other account 409`     |
| AC-6  | e2e   | `test/lead-account-link.e2e-spec.ts`    | `refuses an account that does not match`  |
| AC-7  | e2e   | `test/lead-account-link.e2e-spec.ts`    | `new quotation gets the customer id`      |
| AC-8  | e2e   | `test/lead-account-link.e2e-spec.ts`    | `signed-in customer's lead is linked`     |
| roles | e2e   | `test/lead-account-link.e2e-spec.ts`    | `each role allowed or forbidden`          |
