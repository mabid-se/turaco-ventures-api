# M4-07 WhatsApp text

Status: implemented
Implemented: December 2nd, 2026 (merged in PR #65)
Repo: api
Related spec: API `M4-05-quotation-pdf`, `M4-06-share-link-and-public-quote`; web `M4` quotation builder ("Copy WhatsApp text" button)
Drafted: December 2nd, 2026
Approved: December 2nd, 2026 (owner)
Notes: `docs/specs/M4/m4-07-whatsapp-text.notes.md` (full examples, owner Q&A)

## Goal

Staff get a ready-to-paste WhatsApp message for a saved quotation, in English or Urdu. The API fills a fixed template from the saved quotation; the web only shows and copies it.

## Non-goals

- No sending from the API (no WhatsApp Cloud API), no emailing; staff paste the text themselves.
- No staff-editable templates and no Urdu in the PDF (Q1). Getting the text does not change the status or make a share link.

## Acceptance criteria

AC-1 English text
Given a saved quotation the caller can read
When they call the route with `?lang=en` (or no `lang`)
Then the answer is `200` `{ lang: "en", text }`, and `text` follows the English column of Templates.

AC-2 Urdu text
Given the same quotation
When they call the route with `?lang=ur`
Then `text` follows the Urdu column, with the same number, dates, amounts and line descriptions as the English text.

AC-3 Content
Given a quotation with a name, destination, travel date, days, people, lines and a total
When its text is made
Then it has every Templates row, in order, with lines as bullets (description only) and the total as `PKR 125,000`.

AC-4 Optional parts left out
Given a quotation with no destination, travel date, days or share link
When its text is made
Then those rows are left out, with no empty labels; with 0 children the People row stops after `{people}` (`People: 2`, `افراد: 2 لوگ`).

AC-5 Share link
Given a quotation that has a share link (M4-06)
When its text is made
Then the "View your quote" row shows that link; without a link the row is left out (Q3).

AC-6 Saved data only
Given a quotation whose hotel rate changed after it was saved
When its text is made
Then the total and lines are the saved ones, the same as the PDF.

AC-7 No internal data
Given any role, including `super_admin`
When the text is made
Then it never contains unit cost, cost total, margin, vendor names, notes, the lead's phone or email, or staff names.

AC-8 Dates in words
Given any date in the text, English or Urdu
When it is written
Then it reads like `May 12th, 2026` (Pakistan time), through the one date helper (Q2).

## Affected modules

- `src/quotations/`: new WhatsApp text route (own controller, as the PDF route), a pure text builder holding both templates.
- Reuses `src/common/company/company.constants.ts` (contact numbers), `formatDate` and `formatPkr`. No migration, no new dependency.

## API contract

| Method and path (operation)                                                   | Request                   | Responses                                          |
| ----------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------- |
| `GET /api/v1/admin/quotations/:id/whatsapp-text` (`getQuotationWhatsappText`) | query `lang`: `en` / `ur` | `200` `{ lang, text }`, `400`, `401`, `403`, `404` |

- `text` is plain text with `\n` line breaks and WhatsApp `*bold*` marks; the web copies it as is.

## Templates

`{x}` is filled from the quotation; rows marked * are left out when empty (AC-4).

| Row           | English                                                              | Urdu                                                                |
| ------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Greeting      | `Assalam o Alaikum {name},`                                          | `السلام علیکم {name}،`                                              |
| Intro         | `Thank you for choosing Turaco Ventures. Your quotation *{number}*:` | `Turaco Ventures کا انتخاب کرنے کا شکریہ۔ آپ کی کوٹیشن *{number}*:` |
| Destination * | `📍 Destination: {destination}`                                      | `📍 منزل: {destination}`                                            |
| Travel *      | `📅 Travel: {date} ({days} days)`                                    | `📅 سفر: {date} ({days} دن)`                                        |
| People        | `👥 People: {people} including {children} children (under 10)`       | `👥 افراد: {people} لوگ بمع {children} بچے (10 سال سے کم عمر)`      |
| Includes      | `✅ Includes:` then `• {line}` per line                              | `✅ شامل ہے:` then `• {line}` per line                              |
| Total         | `💰 Total: *PKR {total}*`                                            | `💰 کل رقم: *PKR {total}*`                                          |
| Valid until   | `⏳ Valid until: {validUntil}`                                       | `⏳ آخری تاریخ: {validUntil}`                                       |
| Link *        | `View your quote: {shareUrl}`                                        | `اپنی کوٹیشن دیکھیں: {shareUrl}`                                    |
| Contact       | `Questions? WhatsApp {whatsapp} or call {phone}.`                    | `سوالات کے لیے واٹس ایپ کریں {whatsapp} یا کال کریں {phone}۔`       |

## Data and transaction behavior

Read only: the quotation, its lines and its lead (name, destination, days, people). Archived quotations stay `404`. No write, no transaction.

## Authorization behavior

Same as reading the quotation (`quotations:read`), as the PDF.

| Role                                             | Get the text                                       |
| ------------------------------------------------ | -------------------------------------------------- |
| `super_admin`, `admin`, `operations`, `accounts` | every quotation                                    |
| `sales`                                          | quotations of leads assigned to them; others `404` |
| `customer` / guest                               | `403` / `401`                                      |

## Error behavior

| Case                            | Status | Message                         |
| ------------------------------- | ------ | ------------------------------- |
| `id` not a UUID                 | `400`  | the standard validation message |
| `lang` not `en` or `ur`         | `400`  | `lang must be one of: en, ur`   |
| Missing, archived, not caller's | `404`  | `Quotation not found`           |

## Observability behavior

Each request logs the quotation id, number, `lang` and actor id at `log` level. Names, phones, prices and the text are never logged.

## Assumptions

- Destination: the lead's trip title, else its destination name, else its destination text. Days and people come from the lead; travel date from the quotation.
- Line descriptions are the saved English snapshots, also inside the Urdu text. Digits stay `0-9` in both.
- `{people}` is adults plus children (11 = 8 adults + 3 children). One child reads "1 child" (Urdu `1 بچہ`).
- "Under 10" is wording only; the API has no child-age rule. Every shown status gets the text, with no status label.

## Decisions (owner, December 2nd, 2026)

- Q1 A: fixed templates in code, as the quote terms; wording changes go through a small spec.
- Q2 A: dates stay `May 12th, 2026` inside the Urdu text too (AC-8).
- Q3 A: no share link, no link row; the route never creates one (AC-5).
- Q4: the People row is the owner's wording (total people, including children under 10); the rest as drafted.

## Test evidence

Red and green results come after the build.

| AC    | Level | File                                         | Test name                                      |
| ----- | ----- | -------------------------------------------- | ---------------------------------------------- |
| AC-1  | e2e   | `test/quotations-whatsapp.e2e-spec.ts`       | `English text by default and with lang=en`     |
| AC-2  | e2e   | `test/quotations-whatsapp.e2e-spec.ts`       | `Urdu text with lang=ur`                       |
| AC-3  | unit  | `src/quotations/whatsapp-text.logic.spec.ts` | `every row in order, lines as bullets`         |
| AC-4  | unit  | `src/quotations/whatsapp-text.logic.spec.ts` | `empty parts left out, no 0 children`          |
| AC-5  | unit  | `src/quotations/whatsapp-text.logic.spec.ts` | `link row only when a link exists`             |
| AC-6  | e2e   | `test/quotations-whatsapp.e2e-spec.ts`       | `rate change after save: saved total`          |
| AC-7  | unit  | `src/quotations/whatsapp-text.logic.spec.ts` | `no cost, margin, vendor or contact data`      |
| AC-8  | unit  | `src/quotations/whatsapp-text.logic.spec.ts` | `dates in words in both languages`             |
| roles | e2e   | `test/quotations-whatsapp.e2e-spec.ts`       | `each role allowed or forbidden; bad lang 400` |
