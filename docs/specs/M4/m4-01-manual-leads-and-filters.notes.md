# M4-01 notes: owner Q&A (November 29th, 2026)

The owner answered the five draft questions with "1 b, 2 b, 3 a, 4 a, 5 b".

- **Q1 What must staff fill in?** Example: Sara takes a call, "a Hunza trip for my family, dates not fixed". Options: A the website rules per request type (dates, trip or destination); B only name, phone, source and request type, the rest optional but checked when given. **Chosen B.** Callers often do not know dates yet.
- **Q2 What can staff pick?** Example: a walk-in wants a hotel that is not published yet. Options: A published items only, like the website; B any item that is not archived. **Chosen B.**
- **Q3 May staff choose `website` as the source?** Options: A no, website leads come only from the form; B yes. **Chosen A.** It also follows that a website lead's source cannot be edited away from `website` (AC-10).
- **Q4 The phone already has an open lead.** Options: A save anyway; B `409` naming the open lead number; C save and return the open lead numbers as a warning. **Chosen A.** A sales user cannot open another person's lead anyway. The `submissionKey` still protects against a double click.
- **Q5 Editing details after saving, and archiving.** Options: A a later slice; B this slice. **Chosen B**, so the spec grew AC-10 to AC-12 and the title changed to "Manual leads, detail edits and archive".

Follow-ups settled while writing, without a new question:

- Who may archive follows `src/auth/permissions.ts` as it stands: `leads:delete` is `super_admin`, `admin` and `sales` (sales on their own leads only), matching the roles table in requirements section 7 ("CRUD on leads assigned to them").
- The archive answer follows the M3 content routes: `200` with the record and `archivedAt` set.
- This replaces the workaround in `docs/PROGRESS.md` for the M0-11 live test lead (set it to `invalid`); once live, it can be archived instead.
