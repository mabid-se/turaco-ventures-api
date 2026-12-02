# M4-07 WhatsApp text: notes

Drafted December 2nd, 2026; owner answers the same day (at the end).

## Full example (English)

A trip quotation for Ayesha Khan (8 adults, 3 children), with a share link:

```
Assalam o Alaikum Ayesha Khan,

Thank you for choosing Turaco Ventures. Your quotation *QT-2026-0001*:

📍 Destination: Hunza Valley
📅 Travel: May 12th, 2026 (5 days)
👥 People: 11 including 3 children (under 10)
✅ Includes:
• Hunza Serena, Deluxe room
• Toyota Prado 4x4
💰 Total: *PKR 125,000*
⏳ Valid until: May 20th, 2026

View your quote: https://turacoventures.com/q/<token>

Questions? WhatsApp +92 305 3554532 or call +92 330 5978097.
```

## Full example (Urdu)

```
السلام علیکم Ayesha Khan،

Turaco Ventures کا انتخاب کرنے کا شکریہ۔ آپ کی کوٹیشن *QT-2026-0001*:

📍 منزل: Hunza Valley
📅 سفر: May 12th, 2026 (5 دن)
👥 افراد: 11 لوگ بمع 3 بچے (10 سال سے کم عمر)
✅ شامل ہے:
• Hunza Serena, Deluxe room
• Toyota Prado 4x4
💰 کل رقم: *PKR 125,000*
⏳ آخری تاریخ: May 20th, 2026

اپنی کوٹیشن دیکھیں: https://turacoventures.com/q/<token>

سوالات کے لیے واٹس ایپ کریں +92 305 3554532 یا کال کریں +92 330 5978097۔
```

Blank lines separate the greeting, the details block, the link and the contact line.

## Why the text is made on the server

The template, the date helper and the amount format already live in the API (PDF, public quote). Making the text there keeps one source, so the PDF, the share page and the WhatsApp text never disagree.

## Background

- Requirements section 16.4 left "Urdu WhatsApp text date format" open, assumed English format (Q2).
- The milestone says the Urdu template is "maintained by staff" (Q1). Read here as "staff can ask for wording changes", not a database editor.

## Owner answers (December 2nd, 2026)

- Q1 Template wording owner. Options: A fixed in code; B stored in the database with an admin editor. Owner: "a". "Maintained by staff" means staff ask for changes through a spec.
- Q2 Dates in Urdu text. Options: A `May 12th, 2026`; B Urdu month names. Owner: "a".
- Q3 No share link yet. Options: A leave the row out; B the route makes a link. Owner: "a".
- Q4 Wording. Owner rewrote the Urdu People row: "افراد: 11 لوگ بمع 3 بجے (10 سال سے کم عمر)" (11 people including 3 children under 10). `بجے` was read as a typo for `بچے` (children). The English row follows the same meaning. Everything else as drafted.
