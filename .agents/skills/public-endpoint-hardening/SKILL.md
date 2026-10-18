---
name: public-endpoint-hardening
description: Build endpoints under /public (no login) safely. Use for the public website API and lead capture in M1.
---

# Public endpoint hardening

## When to use
Anything under /api/v1/public.

## Steps (tests first)
1. Controller lives in src/public. Routes are explicit (`@Public()` decorator), read-only except the lead form.
2. Return only published data (`published = true` and `deletedAt = null`). Test that unpublished and archived rows never appear.
3. Never return internal prices, vendor info or staff-only fields. Use dedicated public response DTOs.
4. Lead form: DTO validation, honeypot field (a filled honeypot returns 201 but stores nothing), Cloudflare Turnstile token check (mock the Turnstile call in tests), strict throttle (@nestjs/throttler, for example 5 per minute per IP).
5. Normalize phone numbers and trim text. Limit string lengths and array sizes.
6. Add cache headers only for content that is safe to cache.
7. Test: validation errors (400), throttle (429), honeypot, Turnstile failure (400), happy path (201).

## Do not
- Trust any field from the client for ids, status or owner.
- Log phone numbers or emails.
- Skip throttling "for now".

## Checklist before finishing
- Each public route has a leak test and a validation test
- openapi.json exported
