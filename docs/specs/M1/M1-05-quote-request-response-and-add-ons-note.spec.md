# M1-05 Quote request response and add-on note

Status: implemented
Approved: November 8th, 2026
Repo: api
Related spec: `docs/specs/M1/M1-04-quote-request-and-contact.spec.md`
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Keep the public quote request lead-only and tell the visitor, in the `201` response, when the request does not include hotels or vehicles, because those are optional add-ons the team can add later.

## Non-goals

- No quotation tables, `QT-YYYY-####` numbers, staff quotation endpoints or quick/detailed quotation creation. Those belong to M4 (staff create `quick` or `detailed` quotations, including the `custom` type, from leads).
- No automatic quotation on public submit; the public flow never writes quotation data.
- No change to Turnstile, honeypot, throttling, duplicate detection or `submissionKey` behavior.
- No change to the public listing endpoints or the contact form.
- No price, total or vendor cost data in any public response.
- No new dependencies.

## Acceptance criteria

- AC-1 Given a valid non-duplicate public quote request, when `POST /api/v1/public/quote-requests` succeeds (`201`), then exactly one lead is created and no quotation work happens in the public flow.
- AC-2 Given a public quote request succeeds, when the response is returned, then `data` stays lead-only (`leadId`, `requestType`, and the optional `addOnNote`) with no prices, line totals or quotation fields.
- AC-3 Given a quote request with no chosen hotels and no chosen vehicles, when the `201` response is built, then `data.addOnNote` says that hotels and vehicles are optional add-ons.
- AC-4 Given a quote request that includes at least one chosen hotel or at least one chosen vehicle, when the `201` response is built, then `data.addOnNote` is absent.
- AC-5 Given the request is a duplicate (`409`), when duplicate detection matches, then no lead is created and no add-on note is returned.
- AC-6 Given a retried request with the same `submissionKey`, when the endpoint runs again, then it returns the first `201` body unchanged, including the same add-on note.
- AC-7 Given a contact message (`POST /api/v1/public/contact`), when it succeeds, then its response shape and behavior are unchanged and it never includes `addOnNote`.
- AC-8 Given API docs are exported, when `npm run openapi:export` runs, then the shared `201` response documents `addOnNote` as an optional string.

## Affected modules

- `src/public/leads/public-leads.logic.ts` and `public-leads.logic.spec.ts`: one pure rule that builds the note.
- `src/public/leads/public-leads.service.ts`: add the note to the quote-request response only.
- `src/public/leads/dto/lead-created-response.dto.ts`: optional documented `addOnNote` field.
- `test/public-lead-capture.e2e-spec.ts`: extend the existing HTTP tests.
- `openapi.json` (regenerated).
- `docs/PROGRESS.md` and `docs/reference/public-form-setup.md` (stale M1-05 wording).

## API contract

- `POST /api/v1/public/quote-requests`
  - Auth: public.
  - Request body: unchanged (`CreateQuoteRequestDto`).
  - Success `201`:
    ```json
    {
      "data": {
        "leadId": "3f2a1b4c-5d6e-4f7a-8b9c-0d1e2f3a4b5c",
        "requestType": "trip",
        "addOnNote": "This request does not include hotels or vehicles; they are optional add-ons."
      }
    }
    ```
    `addOnNote` is omitted when a hotel or vehicle was chosen.
  - Errors: unchanged `400`, `409`, `429` in the standard shape.
- `POST /api/v1/public/contact`: no contract change; the shared response never includes `addOnNote` for contact.

## Data and transaction behavior

- No schema change and no migration.
- The existing per-phone lock, idempotency lookup, duplicate check and lead insert transaction stay exactly as they are.
- The note is computed after the successful save from the validated request counts; it is not stored and never changes duplicate-check keys.
- Money and quotation data remain out of scope for this endpoint.

## Authorization behavior

- Both public form routes stay open (no login, no roles).
- No staff or `/me` route is added in this slice.
- Staff quotation creation and owner-only vendor cost visibility stay with M4 and the M2 role guard work.

## Error behavior

- Unchanged: `400` invalid payload or failed spam check, `409` duplicate open request, `429` throttle exceeded.
- A duplicate response keeps the standard `{ statusCode, message, errors }` shape and includes no note.
- Error messages never include the earlier lead's details.

## Observability behavior

- No change to request logging or headers.
- The add-on note contains no personal data and is never logged.
- No audit-log entry: this is a public submission path with no staff-sensitive mutation.

## Dependencies

- Depends on the implemented M1-04 lead capture flow.
- The staff-side quotation rules are recorded in `docs/milestones/M4-leads-and-quotations.md` for their own spec and TDD cycle.

## Assumptions

- The add-on note is informational only; it does not promise a price or a delivery time.
- Adding an optional response field is backward compatible, so the web app can regenerate its client without a breaking change.

## Test evidence

Planned tests (written first, then the minimum code):

| AC   | Level       | File                                          | Test name / check                                                                |
| ---- | ----------- | --------------------------------------------- | -------------------------------------------------------------------------------- |
| AC-1 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`        | `AC-1 creates exactly one website lead from a trip quote request`                |
| AC-2 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`        | `AC-2 and AC-3 add the add-on note to a trip request without hotels or vehicles` |
| AC-3 | Unit (pure) | `src/public/leads/public-leads.logic.spec.ts` | `returns the add-on note when no hotels and no vehicles are chosen`              |
| AC-3 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`        | `AC-2 and AC-3 add the add-on note to a trip request without hotels or vehicles` |
| AC-4 | Unit (pure) | `src/public/leads/public-leads.logic.spec.ts` | `returns no add-on note when a hotel or vehicle is chosen`                       |
| AC-4 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`        | `AC-4 omits the add-on note when a hotel or vehicle is chosen`                   |
| AC-5 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`        | `AC-5 returns a duplicate 409 with no add-on note`                               |
| AC-6 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`        | `AC-8 returns the first response for a retried submission_key`                   |
| AC-7 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`        | `AC-2 creates a general website lead from the contact form`                      |
| AC-8 | HTTP (e2e)  | `test/public-lead-capture.e2e-spec.ts`        | `AC-11 documents both endpoints and the form enums in OpenAPI`                   |

### Red (before implementation)

Unit run (`npm run test:unit -- src/public/leads/public-leads.logic.spec.ts`):

```text
Tests  3 failed | 20 passed (23)
TypeError: buildAddOnNote is not a function
```

HTTP run (`npm run test:e2e -- test/public-lead-capture.e2e-spec.ts`):

```text
Tests  4 failed | 25 passed (29)
- Expected "addOnNote": "This request does not include hotels or vehicles; they are optional add-ons."
+ Received: (field absent)
TypeError: Cannot read properties of undefined (reading 'type')  // LeadCreatedDto.properties.addOnNote
```

(One `beforeEach` hook also hit its 10s default timeout on the first test during this run; it passed on the green run. The database is remote, so the first connect is slow.)

### Green (after implementation)

```text
Unit: Test Files 1 passed (1) | Tests 23 passed (23)
HTTP: Test Files 1 passed (1) | Tests 29 passed (29)
```
