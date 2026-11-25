<!-- Extracted from the full requirements document (docs/requirements-full.md). Section numbers are kept so cross-references still work. -->

## 8. API conventions (apply to every endpoint)

- **Base path:** `/api/v1`. Public endpoints live under `/api/v1/public`. Staff endpoints under `/api/v1/admin`. Customer endpoints under `/api/v1/me`.
- **Format:** JSON in, JSON out. Field names in `camelCase`.
- **IDs:** UUIDs. Public pages use `slug` instead.
- **Money:** whole PKR integers (for example `12500`).
- **Dates:** ISO 8601 in UTC (for example `2026-11-05T09:30:00Z`). Date-only values (travel dates, departure dates, rate validity) are `YYYY-MM-DD` Pakistan calendar days (for example `2026-05-12`) and never shift with time zones; times of day without a date (itinerary stops) are `HH:mm` Pakistan local time.
- **Pagination:** `?page=1&pageSize=20`. Responses: `{ "data": [...], "meta": { "page": 1, "pageSize": 20, "total": 134 } }`.
- **Filtering and search:** query parameters such as `?status=new&q=hunza`. Admin list filters take several values and an exclude form, so staff can include or exclude any filter value (owner, November 26th, 2026; first built for leads in `M2-13-leads-inbox-support`, which sets the parameter style).
- **Errors:** one shape everywhere: `{ "statusCode": 400, "message": "...", "errors": [{ "field": "phone", "message": "..." }] }`.
- **Status codes:** 200 OK, 201 created, 400 invalid input, 401 not logged in, 403 not allowed, 404 not found, 409 conflict, 429 too many requests.
- **Validation:** global `ValidationPipe` with `whitelist: true` (extra fields are stripped).
- **Docs:** Swagger UI at `/api/docs`, JSON spec at `/api/docs-json` (the frontend generates its client from this).
- **CORS:** only the site's own domains allowed. Logged-in calls come through the website's Next.js rewrites, so the session cookie is first-party (decision 26).
- **Soft delete:** "delete" means archive; list endpoints hide archived rows by default.
- **Human-readable text:** anything the API writes for people (PDFs, receipts, WhatsApp text, emails) shows dates as `May 12th, 2026` in Pakistan time through one tested `formatDate` helper (section 16.4). JSON fields stay UTC ISO.
