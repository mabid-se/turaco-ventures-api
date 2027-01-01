# M2-12 notes: client IP behind proxies

Background for `M2-12-client-ip-behind-proxies.spec.md`. Not part of the spec.

## How a website request reaches the API

Browser -> Vercel (`turacoventures.vercel.app`, rewrite of `/api/auth/*` and `/api/v1/*`, see the web's `src/lib/api/rewrites.ts`) -> Render's proxy -> the Node process.

- At Render, `x-forwarded-for` holds a chain: the visitor, then Vercel's outgoing address (evidence: the live sign-in on November 21st, 2026 stored `ip_address = ""`).
- A direct call to the Render URL gives `<whatever the caller sent>, <caller's real address>`. Only the last entry is safe.

## Why Better Auth stores an empty IP

`@better-auth/core` 1.7.18, `getIPFromHeader` (`dist/utils/ip.mjs`):

- Without `advanced.ipAddress.trustedProxies`, a header with more than one address is skipped. With no other header, production returns `null`; the session stores `""` and the rate limiter uses one shared bucket per path (log: "Rate limiting could not determine a client IP").
- With `trustedProxies`, it walks the chain from the right and skips trusted proxy addresses. That needs Vercel's outgoing addresses, which Vercel does not publish (only paid Secure Compute has fixed ones). This is option C in Q1.
- `ipAddressHeaders` lets Better Auth read another header. A header with a single address is trusted as is, so the API must make sure that header can only hold the address the API decided on. That is why the middleware overwrites `x-turaco-client-ip` on every request.

## The Nest side today

- `trust proxy` is `1` in `src/common/setup-app.ts`, so `req.ip` is the last `x-forwarded-for` entry. Through the rewrite that is Vercel's address, so the Nest throttler (60 a minute) and Turnstile's `remoteip` see Vercel, not the visitor.
- The throttle tests send a single `x-forwarded-for` value. That value is also the last entry, so they keep working with the fallback (AC-2).

## The web slice (to draft after approval)

- The web's `proxy.ts` (Next.js 16 middleware) must also match `/api/auth/:path*` and `/api/v1/:path*`. It reads the visitor's address from Vercel (`x-real-ip`, or the first `x-forwarded-for` entry, which Vercel sets itself) and forwards the two request headers.
- `WEB_PROXY_SECRET` must be server-only in the web (never `NEXT_PUBLIC_`).
- To check in the web spec: headers set in `proxy.ts` reach an external rewrite (otherwise `proxy.ts` does the rewrite itself with `NextResponse.rewrite`).

## Small details for the build

- Compare the secret in constant time, so the answer time does not leak it.
- Better Auth shortens IPv6 addresses to their /64 network before using them (its default). The stored session value may look like that.

## Decisions (owner, November 21st, 2026: "keep suggestions and specs approved")

- Q1 How should the API tell a real website request from a forged one sent straight to Render? Options: A shared secret header set by the web's `proxy.ts`; B always trust the second-to-last `x-forwarded-for` address (anyone calling Render directly could fake their IP); C list Vercel's addresses (not published, they change). Chosen: A.
- Q2 What if `WEB_PROXY_SECRET` is missing in production? Options: A refuse to start, like the Gmail settings in M2-11; B start, warn and count everyone by Vercel's address. Chosen: A, so the bug cannot come back silently.
