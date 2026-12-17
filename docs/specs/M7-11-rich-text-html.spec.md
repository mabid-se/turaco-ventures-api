# M7-11 Rich text saved as clean HTML

Status: implemented
Approved: December 15th, 2026 (owner, in chat: "approved").
Implemented: December 15th, 2026 (uncommitted, for the owner's review). Changed during the build, for the
owner to confirm: AC-3 (photo addresses), AC-4 (color list), AC-7 (a command, not a migration); see Build changes.
Repo: api
Related spec: web `M7-15-rich-text-editor` (needs this first); API `M3-02-destinations-crud-and-images`
Drafted: December 15th, 2026. Owner's choice the same day: underline, strike, quote, tables, photos inside the
text, alignment and colors; "use the best one and free that gives more options" (web picks Tiptap).

## Goal

The four long text fields save formatted text as HTML, so alignment, colors, tables and photos survive. The API
cleans every value on save, so only safe, allowed markup is ever stored or served.

## Non-goals

- The editor itself and how pages show the text: web M7-15.
- Short fields (summary, travel tips, card note, highlights): stay plain text.
- Quotation lines, PDFs and WhatsApp texts: they never use these fields.

## The four fields

| Field                     | Text limit (unchanged) | Whole HTML limit (new) |
| ------------------------- | ---------------------- | ---------------------- |
| Destination `description` | 10,000                 | 60,000                 |
| Trip `description`        | 10,000                 | 60,000                 |
| Vehicle `description`     | 1,000                  | 6,000                  |
| Trip day `details`        | 5,000                  | 30,000                 |

The text limit counts the readable characters, without tags, as the web's counter does.

## Acceptance criteria

- AC-1 Given a save with HTML in one of the four fields, then only the allowed markup below is kept; anything else
  (scripts, `style`, `on…` handlers, iframes, forms, unknown tags) is removed and its text kept.
- AC-2 Given a link, then only `http`, `https`, `mailto` and `tel` addresses are kept; others lose the link.
- AC-3 Given a photo, then it is kept only when its address is `https://` (the photo galleries' rule); any other
  address removes the photo. At most 10 photos per field; more is refused with 400.
- AC-4 Given a color, highlight or alignment, then only the class names in the list below are kept.
- AC-5 Given readable text over the text limit, or HTML over the whole HTML limit, then 400 with
  "Description is too long (10,000 characters at most)" (the field's own name and limit).
- AC-6 Given saved HTML, when the public or admin routes return the item, then the field holds the cleaned HTML.
- AC-7 Given existing Markdown values, when `npm run db:convert-rich-text` runs, then each becomes HTML with the
  same headings, bold, italic, lists and links; plain text becomes paragraphs. A second run changes nothing.
- AC-8 Given a value with only empty markup (for example `<p></p>`), then a required field is refused as empty.

**Allowed markup**

| Kind    | Tags and attributes                                                                                                                                                                                               |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blocks  | `p`, `h2`, `h3`, `blockquote`, `hr`, `ul`, `ol`, `li`, `br`                                                                                                                                                       |
| Marks   | `strong`, `em`, `u`, `s`, `a` (`href`), `span` (color class), `mark` (highlight class)                                                                                                                            |
| Tables  | `table`, `thead`, `tbody`, `tr`, `th`, `td` (`colspan`, `rowspan`)                                                                                                                                                |
| Photos  | `img` (`src`, `alt`)                                                                                                                                                                                              |
| Classes | `text-left`, `text-center`, `text-right`, `text-justify`; colors `text-info`, `text-success`, `text-destructive`, `text-muted-foreground`; highlights `bg-primary/30`, `bg-success/20`, `bg-info/20`, `bg-accent` |

## Affected modules

- `src/common/`: one shared HTML cleaner, used by the destination, trip, trip day and vehicle inputs.
- `src/prisma/rich-text-conversion.ts`: the one-time command for AC-7 (no table or column change); the starter
  content seeds write HTML too.
- `openapi.json`: the four fields' descriptions and `maxLength` change.

## API contract

| Method and path                                                      | Request           | Responses                             |
| -------------------------------------------------------------------- | ----------------- | ------------------------------------- |
| POST, PATCH `/admin/destinations`, `/admin/trips`, `/admin/vehicles` | field as HTML     | 201/200 cleaned; 400 AC-3, AC-5, AC-8 |
| PUT `/admin/trips/{id}/days`                                         | `details` as HTML | 200 cleaned; 400 as above             |
| GET public and admin detail routes                                   |                   | the field as cleaned HTML             |

## Data and transaction behavior

- Cleaning runs before validation of length, so limits apply to what is stored.
- The conversion (AC-7) runs once per database (dev, then production at release), one transaction per table.
- Release with web M7-15, never before: today's website cannot show HTML descriptions.

## Authorization behavior

No change: only `content-editing` roles write these fields. Cleaning protects visitors even if a staff account is
misused.

## Error behavior

- 400 messages as AC-3, AC-5, AC-8, in the usual error shape. Removed markup is not an error.

## Observability behavior

- When cleaning removes markup, one log line: field and count removed (the route is in the request log line).
  Never the text itself.

## New packages (need the owner's OK)

- `sanitize-html` (MIT): the allow-list cleaner. `marked` (MIT): Markdown to HTML, for the conversion only.

## Build changes (December 15th, 2026, for the owner to confirm)

- AC-3: photos need `https://`, as the galleries do, not our image host: the request check cannot read the storage
  setting. Scripts and other markup are still removed, so only a staff member could add an outside photo.
- AC-4: amber, glacier and ember text are too faint on a white card (DESIGN.md contrast table), so text colors are
  Ocean, Pine, Chilli and Muted; Amber became a highlight (mockup `m7-15`).
- AC-7: a Prisma migration runs SQL only and cannot read Markdown, so the conversion is the command
  `npm run db:convert-rich-text`, listed in the README.

## Test evidence

| AC                 | Level | File                                           | Test                                                                         |
| ------------------ | ----- | ---------------------------------------------- | ---------------------------------------------------------------------------- |
| AC-1 to AC-4, AC-8 | Unit  | `src/common/rich-text/rich-text.logic.spec.ts` | keeps allowed markup; removes the rest; links, photos, classes; empty markup |
| AC-5               | Unit  | `rich-text.logic.spec.ts`                      | readable length and photo count                                              |
| AC-7               | Unit  | `rich-text.logic.spec.ts`                      | Markdown and plain text convert; HTML and empty left                         |
| AC-1, AC-6         | HTTP  | `test/rich-text.e2e-spec.ts`                   | cleaned HTML stored, served on admin and public routes                       |
| AC-3, AC-5, AC-8   | HTTP  | `test/rich-text.e2e-spec.ts`                   | 10 photos fit, 11 refused; text and HTML limits; empty markup refused        |
| AC-1, AC-5         | HTTP  | `test/rich-text.e2e-spec.ts`                   | trip description and day details cleaned; day limit                          |
| AC-7               | HTTP  | `test/rich-text.e2e-spec.ts`                   | conversion on the test database; second run changes nothing                  |

Red (December 15th, 2026): the unit file failed to load (no `rich-text.logic.ts`); the HTTP file failed 6 of 6
(nothing cleaned, no limits). The AC-7 HTTP test was written after the command, so it never ran red.

Green (December 15th, 2026, local test database): unit 1,276 of 1,276; HTTP 800 of 800. Lint, typecheck and format
check clean. `openapi.json` exported (field descriptions and `maxLength` only); `openapi:check` passes once it is
committed.

## Fix: conversion timeout (December 18th, 2026)

- Owner's report: on the development database, `npm run db:convert-rich-text` stopped at the trip days ("expired
  transaction", Prisma's 5 second default); that table was rolled back, earlier tables were saved.
- Fix: each table with changes runs its updates in one transaction with a 10 minute limit; a table with nothing to
  change opens none. A table still converts fully or not at all, and a second run still changes nothing.
- Test: `test/rich-text.e2e-spec.ts`, "gives each table one transaction with room for a slow, distant database"
  (red: four short batches; green after the fix).

## Implementation notes

- `RichText` (`src/common/rich-text/rich-text.decorator.ts`) cleans in the request transform, then checks the limits.
- The destination's own text check now allows the whole HTML limit (60,000).
- New packages: `sanitize-html`, `marked` (both MIT) and dev `@types/sanitize-html`.
