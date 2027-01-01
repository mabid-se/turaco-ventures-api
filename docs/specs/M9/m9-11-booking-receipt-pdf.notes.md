# M9-11 Booking receipt PDF: notes

Drafted December 30th, 2026. Decided before this spec (owner, December 27th, 2026): optional profession, stamp B with signature 3, no sales tax line, no invoice.

## What the two samples have

Files: `docs/sample invoices/`, AL-042-21 (June 28th, 2021) and AL-297-25 (June 10th, 2025).

| On the samples                                  | In this spec                                       |
| ----------------------------------------------- | -------------------------------------------------- |
| Receipt number, date                            | AC-1                                               |
| Name, profession, city, phone, customer ID      | AC-2; the ID is Q5                                 |
| Method, transaction ids, amount                 | AC-3                                               |
| Three payments in one (5,000 + 40,000 + 55,000) | AC-4, Q4                                           |
| Trip name, departure date, persons, included    | AC-1, AC-2, AC-5                                   |
| Main attractions in a sentence                  | Left out; the app has no such field on a quotation |
| Advance, balance, total                         | AC-4: Paid so far, Balance to pay, Trip total      |
| Sales tax                                       | Left out (owner)                                   |
| Signature and stamp                             | AC-7                                               |
| Company address, phones, social pages           | Address at the end, contacts in the footer         |

The 2021 sample says 11 adults and 4 kids in the text but 5 adults and 1 child in the table. Here persons are printed once, from the quotation.

## Where to keep the signed stamp (Q1)

| Place                        | Private?                                              | Work and cost                                    | Weak point                                                                   |
| ---------------------------- | ----------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------- |
| A Render Secret File         | Yes: only people with access to the Render service    | One upload; one small setting                    | Uploaded again if the hosting changes; needs the owner's own backup          |
| B Setting with the file text | Same as A                                             | No file, but 54 KB pasted into one box           | Easy to paste wrongly; settings are more likely to end up in a log or a tool |
| C Private Cloudflare bucket  | Yes, if set up right                                  | New bucket, new keys, four or five more settings | A network call that can fail; one wrong switch makes it public               |
| D Database                   | Everyone who can read the database or a backup has it | A migration and a way to upload it               | It ends up in every nightly backup                                           |
| E In git, encrypted          | Only while the key is safe                            | A key to keep anyway                             | Git keeps it forever, also after a new signature                             |

- **Chosen: C** (owner, December 30th, 2026: "uploaded to cloudflare and only super-admin or admins can read it with signed token"). A was recommended because it needs no key and no network call.
- Read as: people open the file only through a 5-minute signed link, for `super_admin` and `admin`. The server reads it itself for every receipt, or receipts downloaded by customers, sales and accounts would be unsigned.
- C's weak points are covered: the stamp stays in memory after the first read, a failed read gives an unsigned receipt, and the key can only read this one bucket. The Cloudflare account address is already in `STORAGE_ENDPOINT`, so three settings are enough.
- Not the backup bucket either: it is private, but the app must not hold a key to the backups.
- Not possible: the bucket used now for photos. It is publicly readable (`docs/reference/storage-setup.md`, section 4).
- Render's documentation (read December 30th, 2026, https://render.com/docs/configure-environment-variables): secret files are at `/etc/secrets/<name>` while the app runs, and together may be up to 1 MB. It was not tried on our service yet; the live check after release does that.
- To replace the signature later: upload a new file with the same name and restart the service.
- No place stops a customer from copying the stamp out of a PDF. Drawing it as a picture instead of shapes makes a clean copy slightly harder, so the app does that, with the package `sharp` it already has.

## The signature files and git

- Commit `140df2c` (December 27th, 2026) added all six files of `docs/signatures/` before `.gitignore` listed the folder. Its title is about another change.
- Checked December 30th, 2026: only the local branch `27122026` held it. It is not in `main`, and no branch or pull request on GitHub has that branch name or ends at that commit. GitHub asked for a login to read the repository, so it is not public.
- Deleted December 30th, 2026 (Q7), after checking: it had one commit that `main` lacks, with only these six files, all identical to those on disk. Git keeps the commit on this computer for a while, until its own clean-up.
- AC-9 catches this next time: the ignore rule alone does not stop a file that is already in git.

## Why it is built this way

- **Profession on the lead.** Phone and city are there. The customer account has no profession either, and most customers have no account.
- **Trip run without a quotation.** It has only a customer name and a number of people, so there is no phone or city to print.
- **Persons from the quotation first.** The trip total was agreed for that number.
- **Lead number is not a customer number.** It is `TV`, year and month, then a serial, given to each request.
- **Unsigned stamp in the app.** `docs/design/stamp/stamp-b-signature.svg` is already in git and has no signature, so it can ship with the app. It leaves the line empty to sign by hand.

## Owner's steps after the build

1. Cloudflare, R2: create the bucket `turaco-private`. Leave its public address off.
2. Upload `docs/signatures/stamp-b-signed.svg` into it.
3. Create an API token: Object Read only, for this bucket only.
4. Render, service `turaco-api`, Environment: enter the three `PRIVATE_STORAGE_` settings.
5. On your computer: run `npx prisma migrate dev` once. The three settings in `.env` are optional; without them, receipts are unsigned.
6. Keep a private backup of `docs/signatures/` (already in `shared: MY-CHECKLIST.md`).
