# M7-07 notes: docs and README

Spec: `M7-07-docs-and-readme.spec.md`. Drafted, answered and approved December 12th, 2026. Web counterpart: web
`M7-07-docs-and-readme` (approved December 12th, 2026, same answers Q1 A to Q4 A).

## Owner's answers (December 12th, 2026)

Owner, in chat: "keep the suggestions, but stay aligned with both docs".

| #   | Question                            | Answer and why                                                                                                                       |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Q1  | Who is the README for?              | A: a developer joining the project; the owner guides get one table in `docs/README.md`. Same as the web.                             |
| Q2  | What happens to `docs/SETUP-M0.md`? | A: it stays, marked as M0 history (never delete history).                                                                            |
| Q3  | Add Swagger descriptions?           | A: no. All 134 operations have a summary (checked December 12th, 2026); descriptions would change `openapi.json` for no client gain. |
| Q4  | Guard test for the docs?            | A: yes, as the web's `src/app/docs-consistency.test.ts`.                                                                             |

## Background

- Today `README.md` is three lines and `docs/README.md` still starts with `docs/SETUP-M0.md` as step 1.
