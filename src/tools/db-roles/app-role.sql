-- M7-05: the database user the running API connects as (DATABASE_URL on Render).
-- Run once in the Neon SQL editor as the owner. Steps: docs/reference/deployment-runbook.md.
-- Before running: replace CHANGE_ME_LONG_RANDOM_PASSWORD with a long random password, and
-- neondb / neondb_owner if your database or owner is named differently.
-- test/app-db-role.e2e-spec.ts runs this same file on the test database.

CREATE ROLE turaco_app WITH LOGIN PASSWORD 'CHANGE_ME_LONG_RANDOM_PASSWORD';

-- Read and write rows in every table. No CREATE right, so no table changes:
-- migrations keep running as the owner through DIRECT_URL.
GRANT CONNECT ON DATABASE neondb TO turaco_app;
GRANT USAGE ON SCHEMA public TO turaco_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO turaco_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO turaco_app;

-- Tables and sequences that later migrations create get the same rights.
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO turaco_app;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO turaco_app;

-- The audit log is insert-only, and money records are archived, never deleted.
REVOKE UPDATE, DELETE ON audit_log FROM turaco_app;
REVOKE DELETE ON payment, expense, quotation FROM turaco_app;
