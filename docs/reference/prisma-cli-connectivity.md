# Prisma CLI cannot reach Neon (`P1001`) on the Windows dev machine

Written November 1st, 2026. Applies to the owner's Windows machine and the
Neon `turaco-ventures` project.

## Symptom

`npx prisma migrate status`, `npx prisma migrate dev` and `npm run db:migrate:test`
failed with:

```text
Error: P1001: Can't reach database server at `<host>.aws.neon.tech:5432`
Please make sure your database server is running...
```

At the same time the app, the HTTP tests and any Node script using `pg`
connected to the same database without a problem.

## Root cause

The machine's **IPv6 path to Neon is broken for TLS**. IPv6 accepts the TCP
connection, then the TLS handshake never completes. IPv4 works normally.

Measured on November 1st, 2026 against the `turaco_dev` host:

| Test                    | Result              |
| ----------------------- | ------------------- |
| TCP connect over IPv4   | ~240 ms             |
| TCP connect over IPv6   | ~316 ms             |
| TLS handshake over IPv4 | ~480 ms             |
| TLS handshake over IPv6 | hangs (no response) |

Why only Prisma was affected:

- **Node's `pg` driver** (the app, the tests, the seed) uses "Happy Eyeballs":
  it races IPv4 and IPv6 and keeps whichever answers first, so IPv4 wins.
- **Prisma's schema engine** is a Rust binary that tries the resolved addresses
  **one at a time**, and Windows lists IPv6 first. It spent the whole default
  5 second `connect_timeout` on the dead IPv6 handshake and then reported
  `P1001`.

`P1001` is misleading here: it means "could not reach", not "server is down".

## Permanent fix (PowerShell as Administrator)

Right-click Start → **Terminal (Admin)** and run:

```powershell
netsh interface ipv6 set prefixpolicy ::ffff:0:0/96 60 4
```

This raises IPv4's precedence to `60`, above IPv6's `40`, so Windows hands out
IPv4 addresses first and the engine never tries the broken path. It applies to
new connections immediately and persists across reboots.

Verify the policy:

```powershell
netsh interface ipv6 show prefixpolicies
```

Expected: `60  4  ::ffff:0:0/96` listed above `40  1  ::/0`.

Verify Prisma (should take a few seconds, not ~35):

```powershell
npx prisma migrate status
```

Undo and return to the Windows default:

```powershell
netsh interface ipv6 set prefixpolicy ::ffff:0:0/96 35 4
```

### Verified after the fix (November 1st, 2026)

| Check                                      | Result                                 |
| ------------------------------------------ | -------------------------------------- |
| `netsh interface ipv6 show prefixpolicies` | `60 4 ::ffff:0:0/96` above `40 1 ::/0` |
| Schema engine connect (3 runs)             | OK 3/3, ~3.0 s each                    |
| `npx prisma migrate status` (2 runs)       | "up to date", 9.3 s and 9.2 s          |
| `npx prisma validate` (no database)        | 2.9 s (CLI startup baseline)           |

The ~9 s is CLI startup plus a normal TLS connection to a database in
`us-east-2`; before the change the same command failed with `P1001` after 5 s
and needed 23–51 s to succeed through the 60 s timeout.

If a VPN is in use, reconnect it afterwards; some VPN clients rewrite the
address preference table. Fixing the VPN's IPv6 MTU also removes the cause.

### Seen again November 28th, 2026 (no VPN)

- `show prefixpolicies` listed only the `::ffff:0:0/96` row; without `::/0`,
  Windows still put IPv6 first. Adding the default rows back fixed it:

  ```powershell
  netsh interface ipv6 add prefixpolicy ::1/128 50 0
  netsh interface ipv6 add prefixpolicy ::/0 40 1
  netsh interface ipv6 add prefixpolicy 2002::/16 30 2
  netsh interface ipv6 add prefixpolicy 2001::/32 5 5
  netsh interface ipv6 add prefixpolicy fc00::/7 3 13
  netsh interface ipv6 add prefixpolicy ::/96 1 3
  ```

- Node gives each address 250 ms before trying the next, and a TCP connect to
  Neon takes about 255 ms from here, so about 3 in 8 connects from the tests
  timed out after ~22 s. Run the e2e tests with
  `$env:NODE_OPTIONS = '--network-family-autoselection-attempt-timeout=1000'`
  (8 of 8 connected).

## What the repo does about it

`withConnectTimeout()` in `src/prisma/prisma.logic.ts` (unit tested in
`prisma.logic.spec.ts`) appends `connect_timeout=60` to a URL that does not
already set one. Both `prisma.config.ts` and `prisma.test.config.ts` pass their
URL through it, so the CLI can wait out the IPv6 attempt and fall back to IPv4.

This is a **safety net, not the fix**: it makes migrations succeed on a machine
with a broken IPv6 path, but each command still takes ~35 seconds until the
prefix policy above is applied. The app itself is untouched — `pg` already
handles both address families.

CI (GitHub Actions on Linux) is unaffected and keeps running
`prisma migrate deploy` from the migration files.

## Notes

- The dev database password was printed once in a terminal while debugging with
  `DEBUG=prisma:*`. Rotate the `turaco_dev` password in Neon, update `.env`, and
  do not leave that debug flag on.
- `npm run openapi:export` and the unit tests never need a database, so they are
  a good first check when the connection is in doubt.
- If `P1001` returns after the prefix policy change, check in this order: VPN
  connected, Neon project awake, `DIRECT_URL` host correct, then run the TLS
  comparison above again with `node` and `tls.connect`.
