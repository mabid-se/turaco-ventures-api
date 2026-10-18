<!-- Extracted from section 17 of docs/requirements-full.md. -->

## 17. Spec-first workflow

**Rule:** every new task starts with a spec file, written from the owner's template, approved by the owner, before any test or code exists.

- **Required sections (the owner's template):** `spec-template.md`, copied to `docs/specs/_TEMPLATE.spec.md` in each repo. Every spec file must contain these ten sections, with these exact headings and in this order. They are the **minimum, not the maximum**:

```
# {{ title }}
## Goal
## Non-goals
## Acceptance criteria
## Affected modules
## API contract
## Data and transaction behavior
## Authorization behavior
## Error behavior
## Observability behavior
## Test evidence
```

- **Never drop or rename a required section.** If one does not apply, keep the heading and write `Not applicable: <reason>` (for example "API contract" in a mockup spec).
- **Extra sections are welcome** wherever they make the spec clearer (suggestions are listed below the table). Put each extra where it reads best, keep the required sections in their order, and keep `Test evidence` last. Keep the whole spec short.
- **Metadata lines under the title** (they are not sections): `Status: draft | approved | implemented`, `Repo: api`, `Related spec: <id or none>`, and `Approved: <date>` once the owner approves (date written like `May 12th, 2026`). The agent drafts the spec as `draft`; the owner approves by changing the status; only then does the TDD loop start.
- **Location and naming:** `docs/specs/<milestone>-<nn>-<slug>.spec.md`, for example `docs/specs/M3-02-hotels-api.spec.md`. The title line is the ID plus a short title (for example `# M3-02 Hotels admin API`). The ID appears in the branch name and commit messages.
- **Open questions:** unknowns go in an `## Open questions` section (an extra). The agent asks about them in its reply instead of guessing. The section must be empty (or removed) before the owner approves.
- **Size:** one slice per spec, about ten acceptance criteria at most, one to two pages. Short specs save credits because the agent re-reads them often.
- **Traceability:** number the acceptance criteria (`AC-1`, `AC-2`), each in Given / When / Then form. Every criterion has at least one test, and the **Test evidence** section lists them. Commits mention the spec ID.
- **Test evidence is filled in two steps.** Before coding: a table of `AC`, test level, test file and test name (the plan). After the red step: the command and the failing summary. After the green step: the passing summary, plus the results of lint, typecheck and the full test run. For exempt tasks it says `Tests: n/a (reason)`.
- **Changes:** if behavior must change, update the spec first, then the tests, then the code.
- **Cross-repo work:** the API spec is approved and implemented first; the web spec names it under "API contract" and `Related spec`.

**What each required section means in this repo**

| Required section | What goes in (API repo) |
|---|---|
| Goal | One or two sentences: what the slice delivers and for whom |
| Non-goals | What this slice deliberately does not build; related endpoints left for later |
| Acceptance criteria | Numbered `AC-n`, Given / When / Then, each testable |
| Affected modules | Nest modules and files, Prisma models, shared helpers touched |
| API contract | Method and path, request DTO, response DTO, status codes, pagination and filters, Swagger and `openapi.json` changes |
| Data and transaction behavior | Tables and fields touched, migration name, transaction boundaries, sequence numbers, soft delete, idempotency and concurrency rules, seed data |
| Authorization behavior | Allowed and forbidden roles per endpoint, ownership checks for `/me` routes, public access rules, what is hidden from guests |
| Error behavior | Error cases with status codes and the standard error shape, validation messages, conflicts, rate limiting |
| Observability behavior | What is logged and at which level (no personal data or secrets), audit log entries, health and monitoring hooks |
| Test evidence | Planned tests mapped to acceptance criteria and roles, then the red and green results (see above) |

Suggested extra sections for API specs: `Open questions`, `Assumptions`, `Edge cases`, `Migration and rollout notes`, `Dependencies`.
