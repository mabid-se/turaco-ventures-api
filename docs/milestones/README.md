# Milestones (turaco-api)

One file per milestone. Attach only the milestone you are working on (plus the reference files it lists). Every task inside a milestone starts with a spec in `docs/specs/` (see `docs/specs/README.md`).

| Milestone | Name                           | Outcome                                                                                |
| --------- | ------------------------------ | -------------------------------------------------------------------------------------- |
| M0        | Foundations                    | Project, database, docs page, deployment                                               |
| M1        | Public API and lead capture    | **Go-live #1.** Public content endpoints and quote form                                |
| M2        | Auth, roles and staff          | Login, roles, staff management, leads inbox                                            |
| M3        | Content management             | Staff CRUD for destinations, trips, hotels, vehicles, vendors, uploads                 |
| M4        | Leads and quotations           | Lead tracker, price calculation, quote PDF, share link, WhatsApp text                  |
| M5        | Customer area                  | Customer endpoints, booking requests                                                   |
| M6        | Trip operations and finance    | Trip runs, expenses, payments, receipts, reports                                       |
| M7        | Hardening                      | Audit log, backups, tests, monitoring, docs                                            |
| M9        | Owner requests (December 2026) | Trip costing, readable ids, Google Contacts, gallery, web fixes; recorded, not started |

The web has one more milestone, M8 interactive experience (scroll motion and parallax after launch; owner, November 28th, 2026). It needs no API work.

| Milestone | File                                |
| --------- | ----------------------------------- |
| M0        | `M0-foundations.md`                 |
| M1        | `M1-public-api-and-lead-capture.md` |
| M2        | `M2-auth-roles-and-staff.md`        |
| M3        | `M3-content-management.md`          |
| M4        | `M4-leads-and-quotations.md`        |
| M5        | `M5-customer-area.md`               |
| M6        | `M6-trip-operations-and-finance.md` |
| M7        | `M7-hardening.md`                   |
| M9        | `M9-owner-requests.md`              |

**Section numbers in the milestone files** (for example "section 10" or "section 13.8") refer to `docs/requirements-full.md`. The same content lives in:

| Full-document section                                         | File                                            |
| ------------------------------------------------------------- | ----------------------------------------------- |
| 0, 1, 2 (how to read, big picture, decisions and assumptions) | `docs/reference/overview-and-decisions.md`      |
| 3 (tech stack)                                                | `docs/reference/tech-stack.md`                  |
| 4 (backend crash course and the feature recipe)               | `docs/reference/glossary-and-recipe.md`         |
| 5 (project structure)                                         | `docs/reference/project-structure.md`           |
| 6 (database in plain English)                                 | `docs/reference/database.md`                    |
| 7 (roles and permissions)                                     | `docs/reference/roles-and-permissions.md`       |
| 8 (API conventions)                                           | `docs/reference/api-conventions.md`             |
| 10 (how a quotation total is calculated)                      | `docs/reference/quotation-pricing.md`           |
| 11 (security checklist)                                       | `docs/reference/security-checklist.md`          |
| 12 (environments and deployment)                              | `docs/reference/environments-and-deployment.md` |
| 14 (open items to verify)                                     | `docs/reference/open-items.md`                  |
| 16 (engineering standards)                                    | `docs/STANDARDS.md`                             |
| 17 (spec-first workflow)                                      | `docs/specs/README.md`                          |

### Which repo first (build order across `turaco-api` and `turaco-web`)

**Rule: the API leads, the web follows, one slice at a time.** For every feature, the API slice is specified, built with tests and exported to `openapi.json` first. Only then does the web slice start, using the generated client. Work in vertical slices (for example "destinations API", then "destinations admin page", then the next resource), not "all the API of the milestone, then all the web of the milestone". A contract mistake then shows up after one small slice, not after eight.

| Milestone | First                                                          | Then                                             | Notes                                                                                                                                                        |
| --------- | -------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0        | Both, mostly in parallel                                       | Web API-client slice waits                       | Web format helpers, design system and mockups need no API. The web `M0-03` (API client) waits for API `M0-05` (OpenAPI export) and `M0-06` (health endpoint) |
| M1        | API: public endpoints and lead form                            | Web: public pages and quote form                 | Web mockups for M1 are done in M0, so web UI work can start with static data only if the owner wants a preview; real wiring waits for the API                |
| M2        | API: Better Auth, roles, staff, leads inbox endpoints          | Web: login, guards, admin shell, leads inbox     | Auth is the riskiest cross-repo piece; test it end to end before anything else                                                                               |
| M3        | API: one resource at a time                                    | Web: that resource's admin page                  | Loop per resource: destinations, trips, hotels, vehicles, vendors and rates                                                                                  |
| M4        | API: pricing logic, quotations, PDF, share link, WhatsApp text | Web: quotation builder, share page               | The pricing worked example is the first API test; the web only displays what the preview endpoint returns                                                    |
| M5        | API: `/me` endpoints and booking requests                      | Web: customer account                            | Ownership tests on the API come first                                                                                                                        |
| M6        | API: trip runs, expenses, payments, receipts, reports          | Web: mobile-first expense entry, ledger, reports |                                                                                                                                                              |
| M7        | Both, in parallel                                              |                                                  | Performance, accessibility, error tracking, QA; security checks on the API                                                                                   |

**Exceptions where the web may go first:** HTML mockups and the design system (they are reference files, not code), pure UI components that need no data (shared components, layouts), and static content pages.

**Hand-over between the repos (3 commands):**

1. API repo: `npm run openapi:export`, commit `openapi.json`.
2. Web repo: `npm run generate:type` (copies `../turaco-ventures-api/openapi.json` to `openapi/openapi.json`, then writes `src/lib/api/generated/schema.d.ts` and the zod schemas in `src/types/schemas.ts`; `npm run generate:local` reads the running local API instead).
3. Web repo: commit both files with the feature.

The web repo keeps its own committed copy of `openapi.json`, so it builds without the API repo and agents never need access to the other repo. Specs record the link: the web spec lists the API spec under "Related spec" and "API contract".
