# M9-12 Quotation photos, backup and large plans in production

Status: implemented
Repo: api
Related spec: API `M9-10-quotation-pdf-design` (built; must go live together with this slice), `M0-10` (why optional packages are left out)
Drafted: December 28th, 2026
Approved: December 28th, 2026 (owner, in chat: "approved")

## Goal

Quotation PDFs show the trip, destination or service photo in production too, the nightly backup check accepts edited plans, and a long plan can be saved.

## Background

1. **Photos:** the production install leaves out every "optional" package, to keep test tools off the server. `sharp`, which prepares the photo, needs one of them for its image program. Without it the API starts and PDFs work, but every PDF shows our default photo.
2. **Backup:** changing a quotation's plan replaces its day and included / not included rows. The backup check does not know these two tables, so fewer rows can look like lost data.
3. **Large plans:** the API refuses any request over 100 KB with a `500`. A plan may have 31 days of 8,000 characters, about 250 KB.

## Non-goals

- No new hosting, plan or cost: Render and the existing `Dockerfile` stay.
- No change to the PDF design, or to the size limit of other routes.

## Acceptance criteria

AC-1 Photos in production
Given a production install made the way Render does it, and one made with the `Dockerfile`, when a header photo is prepared,
then it works, for JPG, PNG and WebP.

AC-2 Test tools stay out
Given the same two installs, when their packages are listed, then `vitest`, `vite` and `picomatch` are not there, and CI's production audit covers the same packages.

AC-3 CI notices a break
Given a later change that leaves the image program out again, when CI runs, then it fails.

AC-4 Backup check
Given a quotation whose plan was made shorter, when the backup check compares row counts,
then `quotation_day` and `quotation_inclusion` are not reported; a missing `quotation` row still is.

AC-5 Largest plan
Given a draft quotation, when staff save 31 days of 8,000 characters and 40 included lines of 200 characters, then it is saved.

AC-6 Too large
Given a quotation request over the new limit, or any other request over 100 KB, when it is sent, then the answer is `413` with the standard error shape, not `500`.

## Affected modules

- `Dockerfile`, `render.yaml`, `.github/workflows/ci.yml`: the production install and its check.
- `src/tools/backup/`: the list of tables whose rows may be replaced.
- `src/common/`: the request size limit and the `413` answer.

## API contract

No new route. Creating and changing a quotation accept up to 1 MB. Any route can answer `413` "Request is too large".

## Data and transaction behavior

No migration, and no data is changed.

## Authorization behavior

No change. The larger limit applies only to the staff quotation routes.

## Error behavior

If a photo still cannot be prepared, the PDF uses our default photo, as in M9-10.

## Observability behavior

As in M9-10: a photo that cannot be used is logged as a warning, without names or prices.

## Decisions (owner, December 28th, 2026)

- Q1 A: optional packages stay out; only `sharp`'s image program for the server is added.
- Q2 A: the 1 MB limit is for quotations only; other routes keep 100 KB.

## Test evidence

| AC           | Level | File                                    | Test                                               |
| ------------ | ----- | --------------------------------------- | -------------------------------------------------- |
| AC-1 to AC-3 | CI    | `.github/workflows/ci.yml`              | production install prepares a photo; no test tools |
| AC-4         | unit  | `src/tools/backup/backup.logic.spec.ts` | shorter plan passes; missing quotation reported    |
| AC-5, AC-6   | HTTP  | `test/quotations-plan.e2e-spec.ts`      | largest plan saved; too large answers 413          |

Also: `production-install.logic.spec.ts`, `body-limit.logic.spec.ts` and `error-response.spec.ts` (unit).

- **Red:** both HTTP tests got `500`; the backup test reported the two tables.
- **Green (December 29th, 2026):** unit 1322, HTTP 844; lint, format, types and `openapi.json` clean.
- **Production install, tried on Windows:** the old one fails the check ("Could not load the sharp module"), one with test
  tools fails it too, and the new one passes. The audit includes the image program.
- **Still to see:** Linux and Docker installs, in CI on the pull request.
