# M4 - Leads and quotations

| Field              | Value                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| Repo               | `turaco-api`                                                                                             |
| State              | Built and live                                                                                           |
| Previous milestone | M3                                                                                                       |
| Counterpart        | `turaco-web` milestone M4 (this repo goes first: build the endpoint and export `openapi.json`)           |
| Standards          | `docs/STANDARDS.md`                                                                                      |
| Also read          | `docs/reference/quotation-pricing.md`, `docs/reference/database.md`, `docs/reference/api-conventions.md` |

> Section numbers below are explained in `docs/milestones/README.md`.
> Every task in this milestone starts with an approved spec (`docs/specs/<milestone>/<id>-<slug>.spec.md`), then strict TDD. One spec per slice.

## Slices

All built and merged. Open hand checks are in `docs/PROGRESS.md`.

- [M4-01](../specs/M4/M4-01-manual-leads-and-filters.spec.md): Manual leads, detail edits and archive
- [M4-02](../specs/M4/M4-02-pricing-logic.spec.md): Quotation pricing logic
- [M4-03](../specs/M4/M4-03-quotation-crud-and-preview.spec.md): Quotation CRUD, preview and duplicate
- [M4-04](../specs/M4/M4-04-quotation-numbering-and-status.spec.md): Quotation status and expiry
- [M4-05](../specs/M4/M4-05-quotation-pdf.spec.md): Quotation PDF
- [M4-06](../specs/M4/M4-06-share-link-and-public-quote.spec.md): Share link and public quote
- [M4-07](../specs/M4/M4-07-whatsapp-text.spec.md): WhatsApp text
- [M4-08](../specs/M4/M4-08-dashboard-insights.spec.md): Dashboard insights
- [M4-09](../specs/M4/M4-09-fast-local-e2e.spec.md): Fast local HTTP tests
- [M4-10](../specs/M4/M4-10-drop-quotation-level.spec.md): Drop the quotation level from the API
- [M4-11](../specs/M4/M4-11-quick-quote-required-fields.spec.md): Quick quote required fields
- [M4-12](../specs/M4/M4-12-admins-manage-content.spec.md): Admins manage content
- [M4-13](../specs/M4/M4-13-quick-quote-rules.spec.md): Quick quote rules
- [M4-14](../specs/M4/M4-14-quote-decided-date-and-lead-filters.spec.md): Quote decided date and lead filters

---

**Goal:** Create accurate quotations fast and share them three ways.

**Features covered**

- Manual lead creation (calls, WhatsApp, walk-ins, social)
- Lead tracker filters, assignment (by `super_admin` and `admin`), activity timeline; `sales` sees only the leads assigned to them and those leads' quotations (decision 32)
- Quotation creation from a lead; server-side price calculation; price snapshot
- Quote numbering (`QT-2026-0001`)
- Dashboard insights (owner, November 26th, 2026; `M4-08-dashboard-insights`): per staff member and team numbers for `/admin` (leads handled, confirmed, success rate; month, trip, source and city breakdowns), scoped like leads (decision 32); the web never counts them
- Quotation statuses and validity dates
- Branded PDF generation
- Public share link by secret token
- WhatsApp highlight text in English and Urdu (template based)

**Endpoints**

| Method | Path                                                        | Purpose                                                                                                                                                  |
| ------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/admin/leads`                                              | Create a lead manually (phone required; by `sales`: assigned to the creator; by `admin` or `super_admin`: unassigned or the chosen assignee)             |
| GET    | `/admin/quotations`                                         | List quotations (filters)                                                                                                                                |
| POST   | `/admin/quotations`                                         | Create from a lead (`leadId`, `type`, `level` and items); `level` is removed by `M4-10-drop-quotation-level`                                             |
| GET    | `/admin/quotations/:id`                                     | Read one                                                                                                                                                 |
| PATCH  | `/admin/quotations/:id`                                     | Update items, discount, status, validity                                                                                                                 |
| POST   | `/admin/quotations/preview`                                 | Calculate totals without saving (for live totals in the UI)                                                                                              |
| GET    | `/admin/quotations/:id/pdf`                                 | Download branded PDF                                                                                                                                     |
| POST   | `/admin/quotations/:id/share-link`                          | Create or rotate the share token                                                                                                                         |
| GET    | `/admin/quotations/:id/whatsapp-text?lang=en` or `?lang=ur` | Generated highlights text                                                                                                                                |
| GET    | `/public/quotes/:token`                                     | Read-only public quote data (no staff-only fields)                                                                                                       |
| GET    | `/admin/staff/options`                                      | Active staff for assigning leads (id, name, role); super_admin and admin (the people who assign, decision 32). `GET /admin/staff` stays super_admin only |
| POST   | `/admin/quotations/:id/duplicate`                           | Copy a quotation into a new `draft` with its own number (a change after `sent`)                                                                          |
| GET    | `/admin/trips/:id/quotation-plan`                           | A trip as an editable plan for a quotation: title, departure city, days, included and not included; saves nothing (M9-10)                                |

**Business rules**

- Totals are always calculated on the server (section 10). The client sends choices and quantities, never totals.
- Quotations follow their lead (decision 32): `sales` lists, reads and changes only the quotations of leads assigned to them (another person's quotation answers `404`); `super_admin` and `admin` see all.
- Items copy the rate, name and quantity at creation time (snapshot).
- Only `draft` quotations can have their items edited. After `sent`, create a new version (`POST /admin/quotations/:id/duplicate`) instead of silently changing prices.
- Expired quotations (past `valid_until`) show as `expired` automatically.
- Share token: long random string, not guessable; staff can rotate it to revoke the old link.
- The public quote response contains no vendor names, internal notes or cost data. Customers see only the total, never the price of a service (M9-10).
- When a lead gets a quotation, move it to `quoted` (if it was `new` or `in_discussion`).
- Quote types are `trip`, `hotel`, `transport` and `custom`; levels are `quick` and `detailed`, both created by staff from leads (owner, December 6th, 2026, web `M4-09` Q8: a quick quote now means the guest's website request, which is a lead from `POST /public/quote-requests`; staff quotations are all detailed. Q9 A, the same day: `M4-10-drop-quotation-level` removes it). A lead can have several quotations; a detailed quote can start as a copy of the quick one.
- Team members can see customer quote prices, but never vendor cost prices; cost data is owner-only and not returned in public or normal staff responses.
- Rollout plan: use customer-facing sell prices first; finalize one margin formula in `M4-02-pricing-logic` and then enforce it consistently.

**WhatsApp text (idea)**
A template filled with quote data: customer name, destination, dates or days, people, inclusions summary, total, validity, contact number. Urdu text uses a separate template maintained by staff.

**Acceptance criteria**

- The same inputs always give the same total
- Changing a hotel rate afterwards does not change an existing quotation
- PDF opens correctly and contains logo, quote number, day-by-day plan, what is included, total, validity and terms (M9-10)
- A revoked share link returns 404
