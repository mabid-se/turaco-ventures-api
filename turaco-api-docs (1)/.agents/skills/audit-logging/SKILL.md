---
name: audit-logging
description: Record sensitive actions in an audit log. Use for M7 and whenever a spec says an action must be audited.
---

# Audit logging

## When to use
Role changes, quotation status changes, payment create or void, expense edit, archive of business data, login failures that cross a threshold.

## Steps (tests first)
1. One `AuditService.record({ actorId, action, entityType, entityId, summary, metadata })` writing to the audit_logs table. Insert-only; no update or delete endpoints.
2. Call it inside the same transaction as the change when the change must not happen without a log.
3. `summary` is a short human sentence; `metadata` holds ids and before/after of non-sensitive fields. Never store passwords, tokens, full phone numbers or receipt images.
4. Read endpoint is super_admin only, paginated and filterable by entity and actor.
5. Tests: entry created for each audited action, entry has the right actor, non-super_admin gets 403 on the read endpoint, failure to log rolls back the change when required.

## Do not
- Log request bodies wholesale.
- Let application code modify existing audit rows.

## Checklist before finishing
- Every audited action in the spec has a test
- openapi.json exported
