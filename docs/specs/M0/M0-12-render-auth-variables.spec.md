# M0-12 Auth variables in render.yaml

Status: implemented
Repo: api
Related spec: API `M0-07-docker-and-deploy-pipeline` (revision 1, Render), `M2-01-better-auth-setup`; open item "Auth production check" in `docs/PROGRESS.md`
Drafted: December 3rd, 2026
Approved: December 3rd, 2026 (owner in chat: Q1 A)
Implemented: December 3rd, 2026
Tests: n/a (deploy configuration only; no code, schema or endpoint change)

## Goal

`render.yaml` lists every variable production needs, so a new Render service built from it asks for the auth settings too. Today it skips the six sign-in variables.

## Non-goals

- No change to the values already saved in the Render dashboard.
- No change to config validation, auth code or `.env.example`.
- No new Google or Facebook redirect URIs (web M2-02).

## Acceptance criteria

- AC-1: Given `render.yaml`, when it is read, then it lists `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `FACEBOOK_CLIENT_ID` and `FACEBOOK_CLIENT_SECRET` with `sync: false` (Render asks for them; they are secrets).
- AC-2: Given `render.yaml`, when it is read, then `BETTER_AUTH_URL` is written as `https://turacoventures.vercel.app` like `WEB_URL` (not a secret; Q1 A).
- AC-3: Given the merge to `main`, when Render deploys, then the live sign-in keeps working: the saved dashboard values are not replaced or emptied.
- AC-4: Given the updated file, when compared with `.env.example`, then every production variable in `.env.example` appears in `render.yaml` (`PORT` and `TEST_DATABASE_URL` excepted: Render sets the port, tests never run there).

## Affected modules

- `render.yaml` (six entries with short comments)
- `docs/PROGRESS.md` (close the `render.yaml` part of "Auth production check")

## API contract

Not applicable: no endpoint changes; `openapi.json` unchanged.

## Data and transaction behavior

Not applicable: no schema or data change.

## Authorization behavior

Not applicable: sign-in rules are unchanged.

## Error behavior

Not applicable: production already refuses to start without these variables (M2-01 config check); this slice only documents them.

## Observability behavior

Not applicable: no logging change. No secret value is written in the file.

## Migration and rollout notes

- Render only asks for a `sync: false` value when a service is first created from the file. On an existing service it keeps the saved value.
- `BETTER_AUTH_URL` gets the same value Render already has, so the deploy changes nothing live.
- Owner check after the merge: sign in on the website once.

## Decisions

- Q1 A (owner, December 3rd, 2026): `BETTER_AUTH_URL` is written in the file like `WEB_URL`; it is not a secret and both change together when the site moves to its own domain.

## Test evidence

Tests: n/a (deploy configuration). Evidence:

- `render.yaml` diff with the six entries; no values for secrets.
- `npm run lint`, `npm run format:check` and `npm run typecheck` clean (nothing else changes).
- Owner: Render deploy succeeds and a live sign-in answers as before (AC-3).
