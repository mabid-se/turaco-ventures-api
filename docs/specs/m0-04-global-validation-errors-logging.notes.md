# m0-04 notes: errors, logging, throttling, request-id

These notes capture the recommended choices before implementing `M0-04-global-validation-errors-logging.spec.md`.

## 1) Best option for your goal (client does not hardcode messages)

Your goal is correct: the frontend should **display API-provided messages**, not maintain its own hardcoded error text catalog.

For that, the backend should enforce one global error contract:

```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [{ "field": "phone", "message": "Phone is required" }]
}
```

Recommended backend rules for M0-04:

- One global exception filter formats **all** errors in this shape.
- Validation errors fill `errors[]` with field-level messages.
- Runtime/server errors return safe user text (no stack traces or SQL details).
- Messages come from backend constants/helpers so wording stays consistent.

Plain meaning: frontend only renders `message` and `errors[]`; backend owns the wording.

## 2) Logger choice (now and future)

### Recommended now (M0): Nest built-in logger

- No new dependency.
- Fast to set up.
- Enough for this stage when traffic and complexity are still low.

### Replace later only if needed

Likely future upgrade: **Pino**.

Why teams switch later:

- Better structured JSON logs for log platforms.
- Better performance at higher traffic.
- Easier standard log fields and redaction controls.

Important: changing logger backend later does **not** need API contract changes for frontend.

## 3) Throttling (rate limit) recommendation

Throttling means limiting requests from one client/IP in a time window to reduce abuse and accidental overload.

### Recommended global default for M0-04

- `60 requests / minute / IP`

Why this baseline:

- strong enough to reduce abuse/spam bursts,
- still unlikely to block normal website usage.

Later (M1), route-specific limits should be stricter for public forms, for example:

- `POST /public/quote-requests` and `POST /public/contact`: `5 requests / 10 minutes / IP`

## 4) Best option for request correlation ID

Use `x-request-id` now (simple version):

1. If client sends `x-request-id`, keep it.
2. If missing, API generates one (UUID).
3. API returns `x-request-id` header in the response.
4. Same value is written in request/error logs.

Recommendation for M0-04: keep request-id in headers + logs (not in error JSON body) so the standard error shape stays unchanged.

Plain meaning: when a user reports an issue, you can search logs by one ID and quickly trace that exact request.

## 5) Proposed decisions to carry into the M0-04 spec

- Logger: Nest built-in logger in M0.
- Error responses: one global shape, backend-owned user messages.
- Global throttle default: `60/min/IP`.
- Request correlation: adopt `x-request-id` now (passthrough-or-generate, echo in response header, log it).
