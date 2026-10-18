---
name: openapi-docs
description: Add Swagger decorators and export openapi.json so the frontend can generate its client. Use after adding or changing any endpoint.
---

# OpenAPI docs

## When to use
Any new or changed controller method or DTO.

## Steps
1. Every controller has `@ApiTags('<feature>')`. Every method has `@ApiOperation({ summary })` and responses (`@ApiOkResponse`, `@ApiCreatedResponse`, `@ApiNotFoundResponse` ...) with a response DTO type.
2. Give each method a clear operationId through a naming convention (for example `listHotels`) so generated client names are readable.
3. Every DTO property has `@ApiProperty` (or `@ApiPropertyOptional`) with an example. Use the shared PaginatedResponse and ErrorResponse DTOs.
4. Protected routes are marked with the auth decorator (`@ApiCookieAuth()` or the project's equivalent).
5. Run `npm run openapi:export`; commit the changed openapi.json.
6. In your reply list the endpoints now available and say: "Run npm run api:sync and api:generate in turaco-web."

## Do not
- Return Prisma models; always document and return response DTOs.
- Leave `any` in a response type.

## Checklist before finishing
- openapi.json regenerated and committed; CI drift check would pass
- Swagger UI at /api/docs shows the new endpoints
