---
name: write-spec
description: Draft a spec file from docs/specs/_TEMPLATE.spec.md before any test or code. Use at the start of every task, and again when behavior must change.
---

# Write a spec (API)

## When to use

Every new task, and every behavior change. No spec, no work.

## Steps

1. Read AGENTS.md, docs/STANDARDS.md, the milestone file named in the task and docs/specs/_TEMPLATE.spec.md.
2. Create docs/specs/<milestone>/<id>-<slug>.spec.md (for example M3-02-hotels-admin.spec.md). Title line: `# <id> <short title>`.
3. Under the title add metadata lines: `Status: draft`, `Repo: api`, `Related spec: <web spec id or none>`.
4. Keep the ten required headings exactly, in this order, and `## Test evidence` last. If one does not apply write `Not applicable: <reason>`.
5. Fill each section for the API repo:
   - Goal and Non-goals: short and concrete.
   - Acceptance criteria: numbered AC-1, AC-2, Given / When / Then, about ten at most, each testable.
   - Affected modules: Nest modules, Prisma models, migrations, shared helpers.
   - API contract: method, path, request DTO, response DTO, status codes, pagination, filters, Swagger operation names.
   - Data and transaction behavior: tables touched, constraints, indexes, what runs in one transaction, sequence numbers, soft delete.
   - Authorization behavior: public or guarded, allowed roles, ownership rules for /me routes.
   - Error behavior: 400, 401, 403, 404, 409, 429 cases and their messages in the single error shape.
   - Observability behavior: what is logged (never secrets or personal data), audit entries, request ids.
   - Test evidence: a plan table (AC, level, file, test name). Red and green results come later.
6. Add extra sections when useful: Open questions, Assumptions, Dependencies, Migration notes.
7. Put unknowns under `## Open questions` and ask them in your reply. Explain backend terms in one plain sentence because the owner is new to backend work.
8. Stop. Do not write tests or code. The owner changes the status to `approved`.

## Rules / Do not

- Follow the writing rules in docs/specs/README.md (owner, November 20th, 2026): 60 to 120 lines of text, plain short sentences, say each thing once, what not how, small tables over prose, no research trail (that goes in `<id>-notes.md`), one-line decisions.
- Do not drop, rename or reorder required headings.
- One slice per spec; split if it needs more than about ten criteria.
- Dates in the spec are written like May 12th, 2026.

## Checklist before finishing

- All ten headings present, Test evidence last
- Every AC is testable; every role is mentioned in Authorization behavior
- 120 lines of text or fewer (blank lines not counted); no fact or message repeated in two sections
- Read as the owner: Goal, criteria and questions make sense in about 5 minutes
