# M7-04 notes: monitoring and error tracking

Background for `M7-04-monitoring-and-error-tracking.spec.md`. Not part of the spec.

## Where this comes from

- M7 milestone: "Error tracking (Sentry free tier) and uptime check on `/health`" and "CORS
  `exposedHeaders: ["x-request-id"]`".
- Web M7-03 (approved December 12th, 2026) already reports web errors to Sentry. Its AC-5 (request id on public
  browser calls) waits for the CORS change here.
- PROGRESS known issue (M0-06): the health probe has no timeout; "Revisit in M7 hardening". Taken in as AC-8.

## Questions and answers (owner, December 12th, 2026)

The owner answered "1 a, 2 a" and approved the spec the same day.

**Q1 Which library sends the reports?**

- A: `@sentry/node`, called from our one error filter. Small, and not tied to a Nest version.
- B: `@sentry/nestjs`, the Nest wrapper. More setup, built for performance tracing we do not use.
- C: no Sentry; read Render's log by hand.
- Answer: **A**. The new dependency `@sentry/node` is approved. Reason: the API already has one error filter where
  every 5xx passes, so one call there is enough; the Nest wrapper mainly adds tracing, which is a non-goal.

**Q2 What does the uptime monitor check?**

Today one free monitor pings `/health/live` every 10 minutes. It keeps the free Render service awake and never
queries the database, so Neon can sleep and stay inside its free compute.

- A: add a second monitor on `/health` every 60 minutes that emails on failure.
- B: keep only `/health/live`; database failures show up as Sentry 5xx reports.
- C: check `/health` every 10 minutes (Neon never sleeps; uses much more free compute).
- Answer: **A**. Reason: `/health/live` only proves the process runs; a database outage on a quiet day would
  otherwise go unnoticed until a customer hits it. Once an hour wakes Neon briefly and stays well inside the free plan.

## Choices made in the draft (owner can change them)

- Same privacy rule as the web: no user id in Sentry. The request id links a report to the Render log line, which
  already has the user id, so nothing is lost.
- 5xx only. 4xx answers are normal (validation, sign-in, throttling) and would use up the free quota.
- No tracing and no source map upload: keeps the free quota and the build simple. TypeScript output in `dist` reads
  close to the source.
- Health timeout 10 seconds: a Neon cold start usually takes a few seconds, so 10 leaves room without hanging.

## Things to check at build time

- `@sentry/node` (Q1 A) error capture works without the ESM `--import` loader; the loader is only needed for
  automatic tracing, which is off.
- `sendDefaultPii: false`, and a `beforeSend` step strips `request` data and redacts messages (AC-5).
- Sentry project setting "Prevent storing of IP addresses" on, as the web did.
