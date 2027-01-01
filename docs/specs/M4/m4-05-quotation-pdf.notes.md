# M4-05 Quotation PDF: notes

Owner answers, December 1st, 2026.

## Q1 PDF library

Options: A `pdfkit` (small, draws text and images, fine on the Render free tier); B headless Chrome (`puppeteer`, HTML to PDF, about 150 MB, slow cold starts).
Owner: "a". `pdfkit` is approved as a new dependency (AGENTS.md asks before adding one).

## Q2 Company details and logo

Options: A one constants file plus a logo file in the repo; B env variables; C `system_setting` rows editable later.
Owner: "a", with the details below, and "save them in enums or constants, should be kept at one place if needed to update in future it will be easy".

- Phone: +92 330 5978097
- WhatsApp: +92 305 3554532
- Email: turacoventures@gmail.com
- Address: D17, Sir Syed Street, Iqbal Boulevard, Sector D, DHA Phase II, Islamabad Pakista (the agent reads "Pakista" as "Pakistan")

The WhatsApp number differs from the one printed on the terms paper (0330-5978097, now the phone number); the owner's new values are used.
The logo is copied from the web repo's `public/brand/logo.png` to `assets/logo.png`.

## Q3 Standard terms

Options: A fixed text in code from `Terms Online & print.docx.pdf`; B no terms, only the quotation's notes.
Owner: "a". The owner did not pick paragraphs, so the agent kept those about price and booking (items 4, 5, 6, 8 and 11) and added a validity line and a pointer to the signed form. Conduct rules (seats, drugs, environment, behaviour, private trips: items 1, 2, 3, 7, 9, 10) stay on the undertaking form signed at the start of the trip. The owner can change the list in the constants file or in the spec before approving.

## Q4 Draft download

Options: A every status, with the shown status printed; B only `sent` and later.
Owner: "a".
