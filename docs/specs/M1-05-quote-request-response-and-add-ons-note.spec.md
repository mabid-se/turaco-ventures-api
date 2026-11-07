# M1-05 Quote channels and quick-quote rules

Status: draft
Repo: api
Related spec: `docs/specs/M1-04-quote-request-and-contact.spec.md`
Drafted: November 7th, 2026
Tests: first (unit + HTTP e2e), see Test evidence plan

## Goal

Separate customer quote requests from quotation creation: public requests create leads only, while team members create quick or detailed quotations from leads, with real human-readable quote numbers.

## Non-goals

- No PDF, share-link or WhatsApp quote text in this slice.
- No changes to public listing endpoints.
- No exposure of vendor cost prices to public visitors or non-owner staff.
- No new dependency additions.

## Acceptance criteria

- AC-1 Given a valid non-duplicate public quote request, when `POST /api/v1/public/quote-requests` succeeds (`201`), then exactly one lead is created and no quotation is auto-created.
- AC-2 Given a public quote request response, when it is returned, then it stays lead-only (no totals or line prices).
- AC-3 Given a quote request with no chosen hotels and no chosen vehicles, when the `201` response is built, then it includes a plain add-on note that hotels/vehicles are optional and can be added later.
- AC-4 Given a lead from any source (`website`, `whatsapp`, `call`, `walk_in`, `facebook`, `instagram`), when a team member creates a quote from that lead, then the quote can be `quick` or `detailed`.
- AC-5 Given a quotation is created, when it is saved, then it receives a real number in `QT-YYYY-####` format generated transactionally (unique, race-safe).
- AC-6 Given quote type selection, when a quotation is created, then allowed types are `trip`, `hotel`, `transport` and `custom`.
- AC-7 Given a custom request not fully covered by listed items, when a team member creates a quotation, then they can save a `custom` quote with custom line items while still using server-side totals.
- AC-8 Given duplicate public requests (`409`) or idempotent retries (same `submissionKey`), when request handling runs, then no extra quotation is created from public flow.
- AC-9 Given API docs are exported, when `npm run openapi:export` runs, then public quote-request docs remain lead-only and quotation docs include `custom` type plus `quick|detailed` level.

## Affected modules

- `src/public/leads/public-leads.service.ts` and DTOs (lead-only response + optional add-on note).
- `src/public/leads/public-leads.controller.ts` Swagger response docs.
- `src/quotations/*` (quote creation service and DTOs) for staff-created `quick`/`detailed` quotes.
- `prisma/schema.prisma` and migration: quotation type enum includes `custom` if missing; quote number uniqueness stays enforced.
- `docs/requirements-full.md`, `docs/milestones/*`, `docs/reference/*` (this decision alignment).
- `openapi.json` regenerated.

## API contract

- `POST /api/v1/public/quote-requests`
  - Auth: public.
  - Behavior in this slice: creates a lead only.
  - `201` response: lead-only; may include an add-on guidance note when no hotels/vehicles were selected.
  - Errors unchanged: `400`, `409`, `429` in the standard error shape.

- Staff quotation create endpoint (admin path, existing M4 scope)
  - Creates quotes from leads with explicit `type` (`trip|hotel|transport|custom`) and `level` (`quick|detailed`).
  - On success, returns quote id and real quote number (`QT-YYYY-####`).

## Data and transaction behavior

- Public request transaction remains: lock by phone -> idempotency check -> duplicate check -> create lead (+ lead items) -> commit.
- No quotation write in public request transaction.
- Quotation number generation runs inside quotation-create transaction with unique constraint + retry on conflict.
- Money totals remain whole PKR integers, always server-calculated.
- Cost-price fields (if present in schema later) are never returned by public or non-owner staff responses.

## Authorization behavior

- Public routes remain public for quote/contact forms.
- Quotation creation remains staff-only (`super_admin` and `sales` as allowed creator roles; others per permissions spec).
- Owner-only rule: vendor cost prices are visible only to the owner account.

## Error behavior

- Public quote-request errors unchanged: `400`, `409`, `429`.
- Staff quote create uses standard validation errors (`400`) for unsupported type/level and invalid line combinations.
- Duplicate public request still means `409` and no new write beyond duplicate note.

## Observability behavior

- Public request logs keep request-id/method/path/status/latency and never log phone/email/tokens.
- Quote-create logs include quote id and number, never cost prices.
- Audit logging for quotation create/update stays in M7 audit slice unless pulled earlier by approved spec.

## Dependencies

- Depends on implemented M1-04 lead capture flow.
- Depends on M2 role guard baseline for staff-only quote creation endpoints.
- Aligns with M4 quotation CRUD slices.

## Assumptions

- "Owner-only cost visibility" maps to one owner account in the `super_admin` role until a dedicated owner flag is introduced.
- Add-on note text is informational only and does not change duplicate-check keys.
- Pricing rollout follows the owner decision: interim sell-price handling now; final margin formula locked in M4-02.

## Test evidence

Planned tests (to be written before production code):

| AC   | Level      | File                                   | Test name / check                                                          |
| ---- | ---------- | -------------------------------------- | -------------------------------------------------------------------------- |
| AC-1 | HTTP (e2e) | `test/public-lead-capture.e2e-spec.ts` | `quote request creates lead and no quotation row`                          |
| AC-2 | HTTP (e2e) | `test/public-lead-capture.e2e-spec.ts` | `public response stays lead-only with no totals`                           |
| AC-3 | HTTP (e2e) | `test/public-lead-capture.e2e-spec.ts` | `returns add-on note when no hotels and vehicles are selected`             |
| AC-4 | HTTP (e2e) | quotations e2e                         | `staff can create quick and detailed quotes from leads of every source`    |
| AC-5 | HTTP (e2e) | quotations e2e                         | `quote number is QT-YYYY-#### and unique under concurrent create`          |
| AC-6 | HTTP (e2e) | quotations e2e                         | `accepts trip, hotel, transport and custom quote types`                    |
| AC-7 | Unit + e2e | pricing + quotations e2e               | `custom quote lines still use server-side total calculation`               |
| AC-8 | HTTP (e2e) | `test/public-lead-capture.e2e-spec.ts` | `duplicate and retry paths never create quotations from public flow`       |
| AC-9 | HTTP (e2e) | OpenAPI e2e                            | `public request docs are lead-only; quotation schemas include custom type` |
