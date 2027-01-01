# M7-02 notes: backups and restore test

Research for `docs/specs/M7/M7-02-backups-and-restore-test.spec.md` (December 6th, 2026).

## Neon free plan (checked December 6th, 2026)

- Instant restore (history window): 6 hours on Free, capped at 1 GB of history. Launch: up to 7 days; Scale: up to 30 days. Older pages saying "24 hours" or "7 days" are out of date.
- Instant restore works on root branches only.
- Free plan: 1 manual snapshot (paid plans: 100).
- Conclusion: Neon alone cannot undo a mistake found the next morning, so the app keeps its own nightly dumps. The 6-hour window stays the fastest fix for a mistake noticed within hours.
- Source: https://neon.com/docs/introduction/history-window

## Why a dump in GitHub Actions

- Render's free plan has no cron jobs; GitHub Actions has a schedule and emails on failure.
- The runner can start a throwaway Postgres 17, so every dump is also restored and checked, which meets the M7 criterion "Restore from a backup into a fresh database succeeds" every night, not once.
- The dump tool must be at least the server's version (17). Running it from the `postgres:17` image avoids version drift on the runner.

## Row check

- Decision 38: nothing is hard deleted, so business tables only grow. "At least as many rows as just before the dump" catches a truncated or partial restore without needing an exact snapshot match.
- Better Auth deletes expired sessions and verification rows, so those tables are checked for existence only.

## Cost

- About 3 minutes per run, about 90 minutes a month of the 2,000 free (private repo).
- Dump size today is small (well under 100 MB); 26 kept dumps fit easily in R2's free 10 GB.
