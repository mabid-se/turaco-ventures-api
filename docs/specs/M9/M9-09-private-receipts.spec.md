# M9-09 Private expense receipts

Status: implemented
Repo: api
Related spec: `M6-02` (expenses), `M9-11-booking-receipt-pdf` (the private bucket), `M9-04-gallery`; web M9-09 (not written yet)
Drafted: December 31st, 2026
Approved: December 31st, 2026 (owner, in chat)
Notes: `docs/specs/M9/m9-09-private-receipts.notes.md`

## Goal

A photo of an expense receipt opens only for staff who may see that expense. Today anyone who has its long address can open it, without signing in.

## Non-goals

- Hiding website photos or API addresses completely: not possible, because the browser must load them (`shared: milestones/M9-owner-requests.md`).
- Sending the website's public calls through its own address: web slice. The API already accepts them that way.
- Photos of destinations, trips, hotels and vehicles stay public, because visitors see them.
- Our own address for photos: later, when there is a domain.

## Acceptance criteria

AC-1 New receipts are private
Given the private receipts bucket is set up, when staff upload a receipt photo, then it goes to that bucket, and the address saved on the expense opens nothing by itself.

AC-2 Open a receipt
Given an expense with a private receipt, when staff who may see that expense ask for it, then they get a link that shows the photo (Q1).

AC-3 Nobody else
Given operations staff who are not on that trip run, sales, a customer or a guest, when they ask for the receipt, then they are refused and get no link.

AC-4 Expenses work as before
Given a private receipt, when staff add, edit or archive an expense, then the photo is kept, replaced or cleared as today. An address that is not one of our receipts is refused.

AC-5 Old receipts still open
Given a receipt saved before this change, when staff ask for it, then it opens the same way for them, moved or not.

AC-6 Move the old receipts
Given old receipts in the public bucket, when the owner runs one command, then each photo is copied to the private bucket, checked, and the expense points to the copy. The public copy is treated as in Q2.

AC-7 The move is safe to repeat
Given the move stops halfway, when the command runs again, then it continues with the rest. A photo is never lost, and archived expenses are included.

AC-8 Not set up yet
Given the three new values are missing, when the API runs, then receipts work exactly as today, so the code can go live before the setup.

## Affected modules

- `src/expenses/`, `src/uploads/` (the second bucket), `src/config/`, a new command in `src/tools/`, `package.json` (its script).
- `.env.example`, `render.yaml`, `docs/reference/storage-setup.md`, `openapi.json`. No new package.

## API contract

| Method and path                       | Request   | Responses                                 |
| ------------------------------------- | --------- | ----------------------------------------- |
| `GET /admin/expenses/:id/receipt`     | none      | `200` `url`, `expiresAt`; `404` `503`     |
| `POST /admin/expenses/receipt-upload` | unchanged | unchanged; the link is for the new bucket |

The expense's `receiptUrl` stays in every response, so the edit form keeps working. It says that there is a receipt; the new route opens it.

## Data and transaction behavior

- No migration. The move changes only `receipt_url`, one expense at a time, and only if it still has the old address.
- The order is copy, check the size, save the new address, then Q2. A failure at any point leaves a working photo.
- The command first shows how many photos it will move, and moves them only when it is run with `--apply`.

## Authorization behavior

The new route uses `expenses:read`, with the same limits as opening the expense: super admin, admin and accounts see all; operations only the runs they are on.
The new bucket has no public address and its own key. The signed stamp's bucket and its read-only key do not change.

## Error behavior

| Case                                    | Answer                                            |
| --------------------------------------- | ------------------------------------------------- |
| The expense has no receipt              | `404` "This expense has no receipt photo"         |
| A private receipt, but no bucket set up | `503`                                             |
| Only one or two of the three values set | the API does not start, and names the missing one |
| The new bucket is one we already use    | the API does not start, and says so               |

## Observability behavior

- Opening a receipt logs the expense id and actor id, never the link.
- The move prints how many were moved, skipped and failed, with expense numbers only.

## Assumptions

- The names are `RECEIPTS_STORAGE_BUCKET`, `RECEIPTS_STORAGE_ACCESS_KEY_ID` and `RECEIPTS_STORAGE_SECRET_ACCESS_KEY`.
- Release order: this code, then the web part, then the owner's setup, then the move. Set up before the web part, the website would show an empty block for new receipts.
- The tests use a fake storage. The owner checks the real one once, with the setup guide.

## Open questions

None. The answers are below.

## Decisions (owner, December 31st, 2026)

- Q1 A: a receipt opens with a link that works for 5 minutes.
- Q2 A: the public copy is removed after the private copy is checked.

## Build notes

- The move takes every file in the public receipts folder, also photos that no expense uses any more, because their old addresses open too.
- An edit form opened before the move sends the old address back. The API sees it is the same photo and keeps the new address.

## Test evidence

Built December 31st, 2026 on branch `M9-04-Gallery`, tests first. Red: the settings, storage service, route and command did not exist. Green: see `docs/PROGRESS.md`.

| AC         | Level       | File                                                                 | Test                                    |
| ---------- | ----------- | -------------------------------------------------------------------- | --------------------------------------- |
| AC-1, AC-2 | HTTP        | `test/expense-receipts.e2e-spec.ts`                                  | upload to the private bucket, open      |
| AC-3       | HTTP        | same file, `test/role-matrix.e2e-spec.ts`                            | every role, another run, guest          |
| AC-4       | unit + HTTP | `src/uploads/uploads.logic.spec.ts`, same HTTP file                  | keep, replace, clear, foreign address   |
| AC-5       | HTTP        | `test/expense-receipts.e2e-spec.ts`                                  | old address, before and after the move  |
| AC-6, AC-7 | database    | `test/receipts-move.e2e-spec.ts`                                     | move, stop halfway, run again, archived |
| AC-8       | unit + HTTP | `src/config/config.logic.spec.ts`, `test/admin-expenses.e2e-spec.ts` | none, some, all values; as today        |
