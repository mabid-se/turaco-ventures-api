# M7-10 End-to-end test seed: notes

Spec: `M7-10-e2e-test-seed.spec.md`. Web counterpart: web `M7-05-maestro-critical-flows` (its Q1 A and Q2 A
created this slice: the nightly Maestro workflow runs this API on a throwaway Postgres, and this seed makes the
role accounts there).

## Questions and answers (owner, December 12th, 2026)

Owner's reply: "1 a, 2 a, 3 a", then "approved".

- Q1 Where do the account emails come from?
  - A: fixed in the spec's table (`test-super-admin@example.com` and so on); the web workflow copies them.
  - B: one environment variable per account.
  - Recommended A: the addresses are not secret, and fewer GitHub secrets means less to set up.
  - Answer: A.
- Q2 Where do the passwords come from?
  - A: one `E2E_SEED_PASSWORD` for all six accounts.
  - B: one variable per account.
  - Recommended A: the database is deleted after each CI run, so separate passwords protect nothing.
  - Answer: A.
- Q3 Should the seed add sample data beyond the starter content?
  - A: no; the critical flows (web M7-05 AC-6) make and archive their own leads and trip runs.
  - B: also one New lead, for older `full` flows that expect one.
  - Recommended A; B can follow when a flow needs it.
  - Answer: A.

## Other choices made in the draft

- The sales and operations accounts carry the names in the web's `.maestro/env/env.example` (Bilal Ahmed with
  phone `0333 4445566`, Usman Tariq), so the `full` flows AD-02 and AD-14 also work on the seeded database.
- A rerun leaves existing accounts as they are, like the M2 super admin seed, so a changed password survives.
- The seed never changes an existing user's role; an email taken by another role stops it (AC-7).
