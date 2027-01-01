# M2-12 Client IP behind the Vercel rewrite and Render's proxy

Status: implemented
Repo: api
Related spec: API `M2-01-better-auth-setup`; a small web slice (the web's `proxy.ts` sends the headers below), drafted after this one is approved
Drafted: November 21st, 2026
Approved: November 21st, 2026 (owner, in chat: "keep suggestions and specs approved")
Implemented: November 22nd, 2026 (PR #42). Changed November 22nd, 2026: the Render assumption, AC-2 and Rollout, after the live check (owner, in chat: "ok go ahead")
Notes: `docs/specs/M2/m2-12-client-ip-behind-proxies.notes.md`

## Goal

The API knows each visitor's real IP, even through the website's `/api` rewrite. Sessions record it, and every rate limit counts each visitor on their own.

## Non-goals

- No change to endpoints, rate-limit numbers, cookies or the database.
- No new package. No list of Vercel IP addresses (Vercel does not publish them).
- Direct calls to the Render URL keep working. They are not blocked, only counted by the caller's own address.
- The web changes (setting the headers) are a separate web slice.

## Acceptance criteria

AC-1 Visitor IP through the website
Given a request with the right proxy secret and one valid address in the client-IP header (see API contract)
When it reaches the API
Then sessions, Better Auth's rate limits, the Nest throttler and Turnstile all use that address.

AC-2 A forged header straight to Render is ignored
Given a request without the secret, or with a wrong one, carrying any `x-forwarded-for` or client-IP header
When it reaches the API
Then the API ignores both and uses the last `x-forwarded-for` address. On Render that is its own internal address, so direct callers share one limit.

AC-3 A bad client-IP value
Given the right secret, but the client-IP header is empty, a list or not an IP address
When it reaches the API
Then the API falls back as in AC-2.

AC-4 Sign-in stores the IP
Given a visitor signs in through the website (as AC-1)
When the session is created
Then the session's `ip_address` is the visitor's address, never an empty string.

AC-5 Rate limits count each visitor
Given visitor A has used up a limit (throttler or Better Auth sign-in) through the website
When visitor B signs in or sends a request through the website
Then B is not blocked.

AC-6 Local development is unchanged
Given no proxy and no forwarding headers (development and tests)
When a request arrives
Then the API uses the connection's own address, as today.

AC-7 The setting
Given `WEB_PROXY_SECRET` is missing or shorter than 32 characters
When the app starts
Then production refuses to start (`- WEB_PROXY_SECRET: ...`); development and test start, and AC-1 never applies.

## Affected modules

- `src/common/http/`: new client-IP middleware and a pure `client-ip.logic.ts` (picks the address).
- `src/common/setup-app.ts`: runs the middleware before the auth routes.
- `src/auth/auth.ts`: Better Auth reads the resolved address.
- The throttler and Turnstile need no change: both read `req.ip`, which the middleware sets.
- `src/config/`, `.env.example`, `render.yaml`, `docs/reference/deployment-runbook.md`: the new `WEB_PROXY_SECRET`.

## API contract

No endpoint changes; `openapi.json` is unchanged. New header contract between the web and the API:

| Header                  | Set by         | Value                                     |
| ----------------------- | -------------- | ----------------------------------------- |
| `x-turaco-proxy-secret` | web `proxy.ts` | `WEB_PROXY_SECRET`, same value in Vercel  |
| `x-turaco-client-ip`    | web `proxy.ts` | the visitor's address, as Vercel gives it |

The API removes the secret header before any handler runs. It replaces any client-IP header with the address it decided on.

## Data and transaction behavior

Not applicable: no schema change. Better Auth already writes `session.ip_address`; it now gets a value.

## Authorization behavior

Not applicable: no route or role changes. The secret only decides which address the API believes.

## Error behavior

No new error answers. A wrong secret or a bad address never fails the request; it falls back as AC-2. The `429` answers keep their current shape and numbers.

## Observability behavior

- Wrong secret: one warn line `Client IP header rejected: wrong proxy secret`, without any values.
- Never logged: the secret or any visitor IP address.
- Better Auth's warning "Rate limiting could not determine a client IP" should stop appearing on Render.

## Assumptions

- Render's own internal address (`10.x`) comes last in `x-forwarded-for`, not the caller's (live check, November 22nd, 2026). Only the website's header can carry the visitor.
- Vercel gives the web the visitor's real address and replaces any value the visitor sends.

## Decisions

- Q1 A: the web's `proxy.ts` sends a shared secret header; only then does the API trust its client-IP header.
- Q2 A: production refuses to start without `WEB_PROXY_SECRET` (as AC-7).

## Rollout

1. The owner makes a random 32+ character secret and adds `WEB_PROXY_SECRET` in Render and in Vercel.
2. Deploy the API. Until the web slice ships, every website request is counted by Render's internal address (no worse than today).
3. Ship the web slice. Live check: sign in, the newest session has your public IP. A direct call to Render with a fake `x-forwarded-for` is not counted by the fake address.

## Test evidence

| AC   | Level | File                      | Test                                        |
| ---- | ----- | ------------------------- | ------------------------------------------- |
| AC-1 | unit  | `client-ip.logic.spec.ts` | trusts the client-IP header with the secret |
| AC-2 | unit  | `client-ip.logic.spec.ts` | ignores both headers without the secret     |
| AC-2 | e2e   | `client-ip.e2e-spec.ts`   | forged headers: counted by the last address |
| AC-3 | unit  | `client-ip.logic.spec.ts` | empty, list or text address falls back      |
| AC-4 | e2e   | `client-ip.e2e-spec.ts`   | sign-in stores the visitor's address        |
| AC-5 | e2e   | `client-ip.e2e-spec.ts`   | visitor B is not blocked by visitor A       |
| AC-5 | e2e   | `client-ip.e2e-spec.ts`   | handlers see the visitor, never the secret  |
| AC-6 | e2e   | existing throttle tests   | stay green unchanged                        |
| AC-7 | unit  | `config.logic.spec.ts`    | production requires a 32+ character secret  |

Manual: Rollout step 3.

Live (November 22nd, 2026, owner): `WEB_PROXY_SECRET` in Render and Vercel, the deploy runs and sign-in works. The newest session stores `10.27.173.133` (Render's internal address, not the owner's) instead of `""`. Rollout step 3 waits for the web slice.

Live (December 30th, 2026), Rollout step 3 passed: after a sign-in on the live site, the newest session holds the owner's public address. Six direct calls to Render, four of them with different fake `x-forwarded-for` and client-IP headers and no secret, all counted down one shared limit (59 to 54 left).

Results (November 22nd, 2026):

- Red: `client-ip.logic.spec.ts` 13 of 13 failed against an empty stub; config 4 failed (`WEB_PROXY_SECRET` not read); `client-ip.e2e-spec.ts` 6 of 6 failed (handlers saw Vercel's address, sessions stored the fallback `127.0.0.1`, visitor B got `429`).
- Green: all of the above pass. `npm run test:unit` 708 passed. Lint, format check and typecheck clean; `openapi.json` unchanged.
- HTTP tests: the full run had 16 failures in `leads-admin`, `leads-assignee`, `public-hotel-by-destination` and `public-trips` (untouched files; slow remote test database, one test ran 70 minutes). Rerun of those files: all pass (97 + 7). The GitHub CI run decides.

## Implementation notes

- The middleware sets `req.ip` once, so the throttler and Turnstile need no change.
- Better Auth's limiter is off in tests; AC-5 is proven with the Nest throttler, and AC-4 proves Better Auth reads the same address.
- `trust proxy 1` stays: it keeps `req.protocol` right for secure cookies.
