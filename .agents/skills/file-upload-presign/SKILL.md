---
name: file-upload-presign
description: Presigned upload URLs for images and receipts. Use when the frontend must upload files without sending them through the API.
---

# File upload (presigned URLs)

## When to use
Destination and trip photos, hotel images, expense receipts.

## Steps (tests first)
1. Endpoint `POST /admin/uploads/presign` takes `{ purpose, contentType, sizeBytes }` and returns `{ uploadUrl, fileUrl, expiresAt }`.
2. Validate: purpose in an allowlist, contentType in image/jpeg, image/png, image/webp (receipts may also allow application/pdf if the spec says), sizeBytes at most 5 MB.
3. Generate an unguessable key (`<purpose>/<yyyy>/<uuid>.<ext>`); the presigned URL expires in a few minutes.
4. Store only the final URL in the database, never file bytes.
5. Wrap the storage SDK in one service (`StorageService`) so tests mock it. Tests never call the real storage.
6. Deleting a record does not need to delete the file immediately; note the cleanup plan in the spec.

## Do not
- Accept the file in the API request body.
- Use the original file name in the key.
- Hard-code bucket names or keys; read them from config.

## Checklist before finishing
- Tests: allowed type, rejected type, rejected size, forbidden role, expired or missing config
- openapi.json exported
