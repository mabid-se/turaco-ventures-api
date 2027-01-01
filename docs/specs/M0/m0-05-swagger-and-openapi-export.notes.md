# m0-05 notes: Swagger/OpenAPI drift check decisions

These notes capture answers to the open questions before implementing `M0-05-swagger-and-openapi-export.spec.md`.

## 1) What does CI mean?

CI means **Continuous Integration**.

Plain meaning: every push/PR runs automated checks so issues are caught early, before merge.

## 2) Small GitHub Actions workflow for OpenAPI drift

Decision: **yes, use the small dedicated workflow now**.

Recommended behavior:

1. `npm ci`
2. `npm run openapi:export`
3. fail if `openapi.json` changed (`git diff --exit-code -- openapi.json`)

Why this helps:

- It catches stale OpenAPI contract files immediately on PRs.
- It prevents frontend client generation from drifting from backend code.
- It solves the current formatting/export drift in a focused, fast check.
