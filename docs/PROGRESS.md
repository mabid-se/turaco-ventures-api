# Progress (turaco-api)

## Done

- M0-01 scaffold and tooling: project, tooling and hooks verified (9 of 10 checks pass). Spec `docs/specs/M0-01-scaffold-and-tooling.spec.md`, branch `app-setup`.

## Next

- Fix the Neon connection strings in `.env` (password looks truncated), re-run `npx prisma migrate status` (AC-8), then set the M0-01 spec to `implemented`.
- Then M0-02, M0-03 and M0-04 in the order given in `docs/prompts/README.md` (Prompt A for each).

## Decisions and known issues

- Neon project `turaco-ventures` is in `us-east-2` (far from Pakistan); consider recreating it in Singapore while it is empty.
- Node 24.13.1 is slightly older than the Nest CLI wants (`^24.15.0`); everything works, update when convenient.
- `npm audit` shows 5 dev-only findings from `@nestjs/mau` (Nest scaffold); runtime dependencies have none.
- Once M0-02 adds env validation, `openapi:export` must still work without a database (handle in M0-05).
