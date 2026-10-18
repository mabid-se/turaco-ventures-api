---
name: new-nest-feature-module
description: Create a new NestJS feature module (spec, tests, table, DTOs, service, controller, Swagger). Use when starting any feature such as destinations, hotels, leads or expenses.
---

# New NestJS feature module

## When to use
Any new resource with its own table and endpoints. Requires an approved spec.

## Steps (tests first, see skill tdd-cycle)
1. Write the failing tests: pure logic unit tests, then HTTP tests per
   endpoint and per role.
2. Add or change the model in prisma/schema.prisma (skill prisma-migration).
   Include createdAt, updatedAt and deletedAt.
3. Create src/<feature>/ with: <feature>.module.ts, <feature>.controller.ts,
   <feature>.service.ts, <feature>.logic.ts (if there are rules),
   dto/create-<feature>.dto.ts, dto/update-<feature>.dto.ts,
   dto/<feature>-response.dto.ts.
4. DTOs: validate every field with class-validator and add Swagger decorators.
5. Service: create, findAll (pagination + filters), findOne, update, archive
   (set deletedAt). Business rules live in <feature>.logic.ts, not in the controller.
6. Controller: standard REST routes under /admin/<feature>. Add @Roles(...)
   from src/auth/permissions.ts and Swagger decorators on every route.
7. Register the module in app.module.ts.
8. Run lint, typecheck, tests, then `npm run openapi:export`, and tell the
   frontend which endpoints are ready.

## Do not
- Return Prisma models directly; map to a response DTO.
- Skip validation or guards "for now".
- Hard delete business data.
- Put business logic or Prisma calls in controllers.

## Checklist before finishing
- Every role has an allowed or forbidden test on every endpoint
- Archived rows are hidden from list endpoints
- File sizes within the limits in docs/STANDARDS.md
- lint, typecheck, tests and the OpenAPI export are done
