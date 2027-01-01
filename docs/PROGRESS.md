# Progress (turaco-api)

Updated January 2nd, 2027. One line per slice; the details are in its spec and notes.

## Now

- Nothing is being built. All planned API slices are merged.
- What the owner still does by hand, for both repos: `shared: MY-CHECKLIST.md`.
- Ideas and small known gaps: `docs/reference/open-items.md`.

## Milestones

| Milestone | What                                                      | Slices | State                    |
| --------- | --------------------------------------------------------- | ------ | ------------------------ |
| M0        | Foundations                                               | 14     | Done                     |
| M1        | Public website and lead capture                           | 10     | Done                     |
| M2        | Sign-in, roles and admin shell                            | 15     | Done                     |
| M3        | Content (destinations, trips, hotels, transport, vendors) | 12     | Done                     |
| M4        | Leads and quotations                                      | 14     | Done                     |
| M5        | Customer account, bookings and reviews                    | 9      | Done                     |
| M6        | Trip runs, expenses, payments and reports                 | 9      | Done                     |
| M7        | Hardening and launch                                      | 11     | Done                     |
| M9        | Owner requests                                            | 9      | Built; 1 hand check open |

"Hand check open" means the code is live, but a check by hand that the spec asks for is not ticked yet.

## When a slice is finished

1. Set the spec to `implemented`, or leave it `approved` and say here which check is open.
2. Add or change its line in the table below, and the milestone table above.
3. Put a new decision or known problem in `docs/reference/decisions-and-known-issues.md`.
4. Update the shared project (`../turaco-ventures-docs`): its README says which file for which change.

## Slices

### M0 Foundations

| Slice                                                              | What                                                | State |
| ------------------------------------------------------------------ | --------------------------------------------------- | ----- |
| [M0-01](specs/M0/M0-01-scaffold-and-tooling.spec.md)               | Scaffold and tooling                                | Done  |
| [M0-02](specs/M0/M0-02-config-and-env-validation.spec.md)          | Config and env validation                           | Done  |
| [M0-03](specs/M0/M0-03-prisma-and-test-database.spec.md)           | Prisma and test database                            | Done  |
| [M0-04](specs/M0/M0-04-global-validation-errors-logging.spec.md)   | Global validation, errors and logging               | Done  |
| [M0-05](specs/M0/M0-05-swagger-and-openapi-export.spec.md)         | Swagger and OpenAPI export                          | Done  |
| [M0-06](specs/M0/M0-06-health-endpoint.spec.md)                    | Health endpoint                                     | Done  |
| [M0-07](specs/M0/M0-07-docker-and-deploy-pipeline.spec.md)         | Docker and deploy pipeline                          | Done  |
| [M0-08](specs/M0/M0-08-requirements-alignment-with-web.spec.md)    | Requirements alignment with the web mockups         | Done  |
| [M0-09](specs/M0/M0-09-requirements-alignment-with-web.spec.md)    | Requirements alignment with the web (November 2026) | Done  |
| [M0-10](specs/M0/M0-10-production-install-without-tooling.spec.md) | Production install without build and test tooling   | Done  |
| [M0-11](specs/M0/M0-11-prisma-transaction-wait.spec.md)            | Prisma transaction wait                             | Done  |
| [M0-12](specs/M0/M0-12-render-auth-variables.spec.md)              | Auth variables in render.yaml                       | Done  |
| [M0-13](specs/M0/M0-13-dev-tooling-audit.spec.md)                  | Dev tooling audit cleanup                           | Done  |
| [M0-14](specs/M0/M0-14-production-audit-es-toolkit.spec.md)        | Production audit fix (es-toolkit)                   | Done  |

### M1 Public website and lead capture

| Slice                                                                   | What                                       | State |
| ----------------------------------------------------------------------- | ------------------------------------------ | ----- |
| [M1-01](specs/M1/M1-01-public-destinations.spec.md)                     | Public destinations API                    | Done  |
| [M1-02](specs/M1/M1-02-public-trips.spec.md)                            | Public trips API                           | Done  |
| [M1-03](specs/M1/M1-03-public-hotels-and-vehicles.spec.md)              | Public hotels and vehicles API             | Done  |
| [M1-04](specs/M1/M1-04-quote-request-and-contact.spec.md)               | Quote requests and contact form            | Done  |
| [M1-05](specs/M1/M1-05-quote-request-response-and-add-ons-note.spec.md) | Quote request response and add-on note     | Done  |
| [M1-06](specs/M1/M1-06-seed-starter-content.spec.md)                    | Seed starter content for M1 public website | Done  |
| [M1-07](specs/M1/M1-07-public-card-fields-and-types.spec.md)            | Public card fields and OpenAPI types       | Done  |
| [M1-08](specs/M1/M1-08-public-listing-and-quote-parity.spec.md)         | Public listing and quote parity            | Done  |
| [M1-09](specs/M1/M1-09-hotel-request-by-destination.spec.md)            | Hotel request by destination               | Done  |
| [M1-10](specs/M1/M1-10-remove-public-start-city.spec.md)                | Remove public startCity                    | Done  |

### M2 Sign-in, roles and admin shell

| Slice                                                             | What                                                         | State |
| ----------------------------------------------------------------- | ------------------------------------------------------------ | ----- |
| [M2-01](specs/M2/M2-01-better-auth-setup.spec.md)                 | Better Auth setup                                            | Done  |
| [M2-02](specs/M2/M2-02-roles-guard-and-permissions.spec.md)       | Roles guard and permissions                                  | Done  |
| [M2-03](specs/M2/M2-03-staff-invites-and-deactivation.spec.md)    | Staff invites and deactivation                               | Done  |
| [M2-04](specs/M2/M2-04-leads-inbox-endpoints.spec.md)             | Leads inbox endpoints                                        | Done  |
| [M2-05](specs/M2/M2-05-profile-endpoints.spec.md)                 | Profile endpoints                                            | Done  |
| [M2-06](specs/M2/M2-06-first-super-admin-seed.spec.md)            | First super admin seed                                       | Done  |
| [M2-07](specs/M2/M2-07-admin-dashboard-counts.spec.md)            | Admin dashboard counts                                       | Done  |
| [M2-08](specs/M2/M2-08-lead-assignee-required.spec.md)            | Lead assignee required after new                             | Done  |
| [M2-09](specs/M2/M2-09-admin-role-requirements-alignment.spec.md) | Admin role and lead visibility: requirements alignment (API) | Done  |
| [M2-10](specs/M2/M2-10-admin-role-and-lead-visibility.spec.md)    | Admin role and lead visibility                               | Done  |
| [M2-11](specs/M2/M2-11-gmail-api-auth-email.spec.md)              | Auth emails through the Gmail API                            | Done  |
| [M2-12](specs/M2/M2-12-client-ip-behind-proxies.spec.md)          | Client IP behind the Vercel rewrite and Render's proxy       | Done  |
| [M2-13](specs/M2/M2-13-leads-inbox-support.spec.md)               | Leads inbox support                                          | Done  |
| [M2-14](specs/M2/M2-14-profile-fields-and-avatars.spec.md)        | Profile fields and avatars                                   | Done  |
| [M2-15](specs/M2/M2-15-staff-search-by-phone.spec.md)             | Staff search by phone                                        | Done  |

### M3 Content (destinations, trips, hotels, transport, vendors)

| Slice                                                            | What                                      | State |
| ---------------------------------------------------------------- | ----------------------------------------- | ----- |
| [M3-01](specs/M3/M3-01-vendors-crud.spec.md)                     | Vendors CRUD                              | Done  |
| [M3-01b](specs/M3/M3-01b-vendor-bank-accounts.spec.md)           | Vendor bank accounts                      | Done  |
| [M3-02](specs/M3/M3-02-destinations-crud-and-images.spec.md)     | Destinations CRUD, attractions and images | Done  |
| [M3-03](specs/M3/M3-03-hotels-room-types-and-rates.spec.md)      | Hotels, room types and rates              | Done  |
| [M3-04](specs/M3/M3-04-vehicles-and-rates.spec.md)               | Vehicles and rates                        | Done  |
| [M3-05](specs/M3/M3-05-trips-crud.spec.md)                       | Trips CRUD and images                     | Done  |
| [M3-06](specs/M3/M3-06-itinerary-inclusions-departures.spec.md)  | Trip itinerary, inclusions and departures | Done  |
| [M3-07](specs/M3/M3-07-uploads-presign.spec.md)                  | Image uploads with presigned URLs         | Done  |
| [M3-08](specs/M3/M3-08-ci-minutes.spec.md)                       | Fewer CI minutes                          | Done  |
| [M3-09](specs/M3/M3-09-vendor-code-and-list-filters.spec.md)     | Vendor code and list filters              | Done  |
| [M3-10](specs/M3/M3-10-trip-next-departure-and-day-zero.spec.md) | Trip next departure and Day 0             | Done  |
| [M3-11](specs/M3/M3-11-content-created-by-filter.spec.md)        | "Added by" on content and its list filter | Done  |

### M4 Leads and quotations

| Slice                                                               | What                                   | State |
| ------------------------------------------------------------------- | -------------------------------------- | ----- |
| [M4-01](specs/M4/M4-01-manual-leads-and-filters.spec.md)            | Manual leads, detail edits and archive | Done  |
| [M4-02](specs/M4/M4-02-pricing-logic.spec.md)                       | Quotation pricing logic                | Done  |
| [M4-03](specs/M4/M4-03-quotation-crud-and-preview.spec.md)          | Quotation CRUD, preview and duplicate  | Done  |
| [M4-04](specs/M4/M4-04-quotation-numbering-and-status.spec.md)      | Quotation status and expiry            | Done  |
| [M4-05](specs/M4/M4-05-quotation-pdf.spec.md)                       | Quotation PDF                          | Done  |
| [M4-06](specs/M4/M4-06-share-link-and-public-quote.spec.md)         | Share link and public quote            | Done  |
| [M4-07](specs/M4/M4-07-whatsapp-text.spec.md)                       | WhatsApp text                          | Done  |
| [M4-08](specs/M4/M4-08-dashboard-insights.spec.md)                  | Dashboard insights                     | Done  |
| [M4-09](specs/M4/M4-09-fast-local-e2e.spec.md)                      | Fast local HTTP tests                  | Done  |
| [M4-10](specs/M4/M4-10-drop-quotation-level.spec.md)                | Drop the quotation level from the API  | Done  |
| [M4-11](specs/M4/M4-11-quick-quote-required-fields.spec.md)         | Quick quote required fields            | Done  |
| [M4-12](specs/M4/M4-12-admins-manage-content.spec.md)               | Admins manage content                  | Done  |
| [M4-13](specs/M4/M4-13-quick-quote-rules.spec.md)                   | Quick quote rules                      | Done  |
| [M4-14](specs/M4/M4-14-quote-decided-date-and-lead-filters.spec.md) | Quote decided date and lead filters    | Done  |

### M5 Customer account, bookings and reviews

| Slice                                                         | What                                            | State |
| ------------------------------------------------------------- | ----------------------------------------------- | ----- |
| [M5-01](specs/M5/M5-01-me-quotes.spec.md)                     | Customer quotes (`/me/quotes`)                  | Done  |
| [M5-02](specs/M5/M5-02-me-itineraries.spec.md)                | Customer itineraries (`/me/itineraries`)        | Done  |
| [M5-03](specs/M5/M5-03-me-payments-and-receipts.spec.md)      | Customer payments and receipts (`/me/payments`) | Done  |
| [M5-04](specs/M5/M5-04-booking-requests-customer.spec.md)     | Booking requests (customer)                     | Done  |
| [M5-05](specs/M5/M5-05-booking-requests-admin.spec.md)        | Booking requests (staff)                        | Done  |
| [M5-06](specs/M5/M5-06-link-earlier-leads-to-account.spec.md) | Link earlier leads to a customer account        | Done  |
| [M5-07](specs/M5/M5-07-reviews-customer.spec.md)              | Reviews (customer)                              | Done  |
| [M5-08](specs/M5/M5-08-reviews-moderation-and-public.spec.md) | Reviews moderation and public list              | Done  |
| [M5-09](specs/M5/M5-09-quotations-customer-filter.spec.md)    | Customer filter on the staff quotations list    | Done  |

### M6 Trip runs, expenses, payments and reports

| Slice                                                                | What                               | State |
| -------------------------------------------------------------------- | ---------------------------------- | ----- |
| [M6-01](specs/M6/M6-01-trip-runs.spec.md)                            | Trip runs                          | Done  |
| [M6-01b](specs/M6/M6-01b-trip-run-staff.spec.md)                     | Trip run staff                     | Done  |
| [M6-01c](specs/M6/M6-01c-staff-options-for-every-staff-role.spec.md) | Staff options for every staff role | Done  |
| [M6-02](specs/M6/M6-02-expenses-and-categories.spec.md)              | Expenses and categories            | Done  |
| [M6-02b](specs/M6/M6-02b-expense-day-totals.spec.md)                 | Expense day totals                 | Done  |
| [M6-03](specs/M6/M6-03-payments-and-receipt-numbers.spec.md)         | Payments and receipt numbers       | Done  |
| [M6-04](specs/M6/M6-04-receipt-pdf-and-whatsapp-text.spec.md)        | Receipt PDF and WhatsApp text      | Done  |
| [M6-05](specs/M6/M6-05-trip-summary.spec.md)                         | Trip summary                       | Done  |
| [M6-06](specs/M6/M6-06-reports-and-csv.spec.md)                      | Trip runs report and CSV           | Done  |

### M7 Hardening and launch

| Slice                                                          | What                           | State |
| -------------------------------------------------------------- | ------------------------------ | ----- |
| [M7-01](specs/M7/M7-01-audit-log.spec.md)                      | Audit log                      | Done  |
| [M7-02](specs/M7/M7-02-backups-and-restore-test.spec.md)       | Backups and restore test       | Done  |
| [M7-03](specs/M7/M7-03-test-coverage-review.spec.md)           | Test coverage review           | Done  |
| [M7-04](specs/M7/M7-04-monitoring-and-error-tracking.spec.md)  | Monitoring and error tracking  | Done  |
| [M7-05](specs/M7/M7-05-security-review.spec.md)                | Security review                | Done  |
| [M7-06](specs/M7/M7-06-notification-module-scaffold.spec.md)   | Notification module scaffold   | Done  |
| [M7-07](specs/M7/M7-07-docs-and-readme.spec.md)                | Docs and README                | Done  |
| [M7-08](specs/M7/M7-08-visitor-log.spec.md)                    | Visitor log                    | Done  |
| [M7-09](specs/M7/M7-09-refused-requests-and-ip-blocks.spec.md) | Refused requests and IP blocks | Done  |
| [M7-10](specs/M7/M7-10-e2e-test-seed.spec.md)                  | End-to-end test seed           | Done  |
| [M7-11](specs/M7/M7-11-rich-text-html.spec.md)                 | Rich text saved as clean HTML  | Done  |

### M9 Owner requests

| Slice                                                          | What                                                   | State                             |
| -------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------- |
| [M9-01](specs/M9/M9-01-trip-cost-calculator.spec.md)           | Trip cost calculator                                   | Done                              |
| [M9-02](specs/M9/M9-02-readable-ids.spec.md)                   | Readable ids in addresses                              | Done                              |
| [M9-03](specs/M9/M9-03-google-contacts.spec.md)                | Add a lead to Google Contacts                          | Done                              |
| [M9-04](specs/M9/M9-04-gallery.spec.md)                        | Gallery of photos and videos                           | Done                              |
| [M9-09](specs/M9/M9-09-private-receipts.spec.md)               | Private expense receipts                               | Done                              |
| [M9-10](specs/M9/M9-10-quotation-pdf-design.spec.md)           | New quotation PDF design                               | Done                              |
| [M9-11](specs/M9/M9-11-booking-receipt-pdf.spec.md)            | Booking receipt PDF                                    | Done                              |
| [M9-12](specs/M9/M9-12-quotation-production-readiness.spec.md) | Quotation photos, backup and large plans in production | Done                              |
| [M9-13](specs/M9/M9-13-faster-http-tests.spec.md)              | Faster HTTP tests                                      | Built and merged, hand check open |
