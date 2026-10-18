---
name: rbac-permissions
description: Protect routes with roles and keep all permissions in src/auth/permissions.ts. Use when adding any route that needs a login or a role.
---

# RBAC permissions

## When to use
Every non-public route.

## Roles
super_admin, sales, operations, accounts, customer. The matrix is in docs/reference/roles-and-permissions.md and is encoded only in src/auth/permissions.ts.

## Steps (tests first)
1. For the new route decide the permission key (for example `hotels:write`) and add it to permissions.ts for the roles that have it.
2. Write the HTTP tests first: one allowed and one forbidden test per role, plus an unauthenticated test (401).
3. Put the guard and `@Roles(...)` (or the permission decorator) on the controller method.
4. For /me routes always filter by the session user id. Never accept a userId from the request. Test that user A cannot read user B's record (404 or 403 as the spec says).
5. For "own entries only" rules (operations editing their own expenses) check ownership in the service and test it.

## Do not
- Write role names inside controllers or services except through permissions.ts.
- Skip a role in the tests.
- Rely on the frontend hiding a button.

## Checklist before finishing
- Test count = routes x roles (allowed or forbidden each)
- permissions.ts is the only place that changed for the matrix
