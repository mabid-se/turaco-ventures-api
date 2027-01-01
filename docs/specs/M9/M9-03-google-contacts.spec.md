# M9-03 Add a lead to Google Contacts

Status: implemented
Repo: api
Related spec: API `M2-11-gmail-api-auth-email` (same way of signing in to Google), `M9-02-readable-ids`; web M9-03 (not written yet)
Drafted: December 31st, 2026
Approved: December 31st, 2026 (owner, in chat)
Notes: `docs/specs/M9/m9-03-google-contacts.notes.md` (Google's rules, reasons)
Setup: `docs/reference/google-contacts-setup.md`

## Goal

Staff press "Add to Google Contacts" on a lead, and the person is saved in the company's Google account. If they are already there, the lead page shows their contact card instead.

## Non-goals

- Nothing is added automatically, and website visitors never see this (owner, December 27th, 2026).
- The app never deletes a Google contact, and never removes a phone number or email from one.
- No import of Google contacts, no adding many leads at once, no vendors or staff.
- The button, the card and the privacy policy line are the web slice.

## Acceptance criteria

AC-1 Add
Given a lead whose phone is not in Google Contacts, when staff press the button, then one contact is added (Q3) and the card is returned.
The lead's history says "Added to Google Contacts".

AC-2 Already there
Given a contact with the lead's phone, when staff press the button, then nothing is added and that contact's card is returned.
`0300 1234567` in Google counts as the same number as `+923001234567`.

AC-3 The match is remembered
Given AC-1 or AC-2, when any lead with that phone is opened, then its card shows without pressing the button.

AC-4 The card (Q1)
Given a remembered match, when the lead page opens, then the card has the contact's name, phones and emails as they are in Google now.
If the contact was deleted in Google, the match is forgotten and the button is back.

AC-5 Differences
Given a lead and contact with another name, phone or email, when the card is shown, then it lists each difference with both values.
Capital letters and extra spaces do not count. An empty field on the lead is not a difference.

AC-6 Update contact (Q2)
Given differences, when staff press "Update contact", then the contact gets the lead's details, and the lead's history says "Google contact updated".
Without that press, nothing in Google changes.

AC-7 Only the super admin gets the link
Given the card, when a super admin asks for it, then it has the "Open in Google Contacts" address. For every other role that field is empty.

AC-8 Never twice
Given two staff press the button for the same phone at the same moment, then only one contact is added.

AC-9 Google fails
Given Google does not answer or refuses, when staff press the button or open the card, then they get a clear message. The lead itself opens and saves as usual.

AC-10 Not set up
Given the three Google values are missing, when the API starts, then it starts normally, and the card's status is `off` so the web hides the button.

## Affected modules

- New `src/google-contacts/`: the routes, the calls to Google, and the comparing rules in one pure file.
- `src/auth/permissions.ts`, `src/config/`, `.env.example`, `prisma/schema.prisma`, `openapi.json`. No new package.

## API contract

| Method and path                         | Request | Responses                                           |
| --------------------------------------- | ------- | --------------------------------------------------- |
| `GET /admin/leads/:id/google-contact`   | none    | `200` card; `404` `503`                             |
| `POST /admin/leads/:id/google-contact`  | none    | `200` card, with `added` true or false; `404` `503` |
| `PATCH /admin/leads/:id/google-contact` | none    | `200` card; `404` `409` `503`                       |

The card: `status` (`off`, `not_added` or `saved`), `contact` (name, phones, emails), `differences` (field, lead value, Google value) and `openUrl`.
The lead's details are read on the server, never sent by the browser. The lead page's own route does not change.

## Data and transaction behavior

- Migration `m9_03_google_contact`: one new table with the phone (unique) and Google's contact number. It only adds.
- No name or email from Google is stored; they are read when the card is shown (Q1).
- The phone is reserved in the table before Google is asked, which is what makes AC-8 work. If Google fails, the reservation is released.
- A forgotten match is emptied, not deleted, so the nightly backup check stays correct.

## Authorization behavior

| Permission               | Who                            | For             |
| ------------------------ | ------------------------------ | --------------- |
| `google-contacts:read`   | super admin, admin, sales      | the card        |
| `google-contacts:update` | super admin, admin, sales (Q4) | add and update  |
| `google-contacts:link`   | super admin                    | the link (AC-7) |

Sales only reach leads assigned to them, as today; another lead is `404`. Other staff and customers get `403`, a guest `401`.
Google's keys stay on the server and are never in a response.

## Error behavior

| Case                                    | Answer                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| Google fails or is too slow (10 s)      | `503` "Google Contacts is not answering. The lead is saved; try again later" |
| Pressed while not set up                | `503` "Google Contacts is not set up"                                        |
| Update, but the contact is gone         | `409` "This contact is no longer in Google. Add it again"                    |
| Only one or two of the three values set | the API does not start, and names the missing one                            |

## Observability behavior

- Adding and updating log the lead id and actor id, never a name, phone, email or Google's contact number.
- A refused Google key logs an error with Google's short reason, so monitoring reports it. No audit log entry; the lead's history has it.

## Assumptions

- If two contacts have the same number, the first one Google returns is used.
- If the lead's phone is edited, the card follows the new number.
- Google cancels the key after 6 months without use. Opening a lead that has a card counts as use.
- The tests use a fake Google. The real account is checked once, by the owner, after the setup guide.

## Open questions

None. The answers are below.

## Decisions (owner, December 31st, 2026)

- Q1 A: the card stays in sync with Google: it shows what Google has at that moment. Changes to Google still need the "Update contact" press.
- Q2 A: "Update contact" replaces the name, and adds a new email or phone beside the old ones.
- Q3 A: a new contact has the name, phone and email only.
- Q4 A: everyone who can edit the lead can add and update: super admin, admin, and sales for their own leads.

## Test evidence

Built December 31st, 2026 on branch `M9-03-GoogleContacts`, tests first. Red: the module, routes, permissions and settings did not exist. Green: see the summary in `docs/PROGRESS.md`.

| AC         | Level       | File                                                                     | Test                                           |
| ---------- | ----------- | ------------------------------------------------------------------------ | ---------------------------------------------- |
| AC-1, AC-3 | HTTP        | `test/google-contacts.e2e-spec.ts`                                       | added once, history note, second lead          |
| AC-2, AC-5 | unit + HTTP | `src/google-contacts/google-contacts.logic.spec.ts`, same HTTP file      | number formats, later page, differences        |
| AC-4, AC-6 | HTTP        | `test/google-contacts.e2e-spec.ts`                                       | changed or deleted in Google, update, `409`    |
| AC-7       | HTTP        | `test/google-contacts-roles.e2e-spec.ts`, `test/role-matrix.e2e-spec.ts` | link by role, own leads, guest                 |
| AC-8       | HTTP        | `test/google-contacts.e2e-spec.ts`                                       | three presses at once, reservation runs out    |
| AC-9       | unit + HTTP | `src/google-contacts/people-client.spec.ts`, same HTTP file              | slow, refused, reservation released, safe logs |
| AC-10      | unit + HTTP | `src/config/config.logic.spec.ts`, same HTTP file                        | none, some, all values                         |

## Build notes

- The shared error filter hides the message of every `5xx`. `ShownUnavailableException` (`src/common/errors/`) is the one exception, for messages written for the user.
- Google's documents do not say what a deleted contact answers. The app treats `404` as deleted; the owner's live check covers it.
- 10 seconds is the limit for each call to Google. A second press waits up to 10 seconds for the first one, then gets the `503`.
