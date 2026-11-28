# M3-07 Image uploads with presigned URLs

Status: draft
Repo: api
Related spec: API `M3-02` to `M3-05` (their image lists store the URL this slice gives); web M3 admin image picker (not written yet)
Drafted: November 29th, 2026
Notes: `docs/specs/m3-07-uploads-presign.notes.md` (storage research, Q&A)
Tests: first (unit + HTTP e2e), see Test evidence

## Goal

Let operations and the super admin upload destination, trip, hotel and vehicle photos from the admin pages. The API hands out a short-lived upload link; the browser sends the file straight to storage and saves the returned URL in the image list.

## Non-goals

- No file bytes pass through the API, and no file is stored in the database (only its URL, through the existing image-list routes).
- No expense receipts (M6 adds that purpose) and no profile photo upload (M2-14 keeps the Google or Facebook picture).
- No deleting files from storage when an image is removed or archived (see Migration and rollout notes).
- No resizing, compressing or virus scanning.
- No change to the image-list routes or the public endpoints (Q3).

## Acceptance criteria

- AC-1 Upload link. Given an operations or super admin user, when they call `POST /admin/uploads/presign` with `{ purpose: "trip", contentType: "image/jpeg", sizeBytes: 812000 }`, then the answer is `201` with `uploadUrl`, `fileUrl` and `expiresAt`.
- AC-2 File name. Then `fileUrl` is the public storage address plus `trip/2026/<random id>.jpg`: the year is the current UTC year, the extension follows the type (`jpg`, `png`, `webp`), and the original file name is never used.
- AC-3 Short life. Then `expiresAt` is 5 minutes after the request (UTC ISO string), and the link stops working after that.
- AC-4 Exact file. Then the link only accepts a file of exactly `sizeBytes` bytes with that `contentType`; storage refuses anything else.
- AC-5 Purpose. `purpose` must be one of `destination`, `trip`, `hotel`, `vehicle`; anything else is `400` on that field.
- AC-6 Type. `contentType` must be `image/jpeg`, `image/png` or `image/webp`; `image/gif`, `application/pdf` or anything else is `400` on that field.
- AC-7 Size. `sizeBytes` must be a whole number from 1 to 5,242,880 (5 MB); `0`, `5242881` or `1.5` is `400` on that field.
- AC-8 Not set up. Given the storage settings are empty (allowed in development and test), when anyone allowed calls the route, then the answer is `503` "File upload is not set up". In production the app refuses to start without them.
- AC-9 Roles. Rules as the Authorization table; a signed-out caller gets `401`.
- AC-10 Log. Each link given out writes one log line (AC-1 to AC-7 values only, never the signed link).

## Affected modules

- `src/uploads/` (new module): controller, service, DTOs, `uploads.logic.ts` (key and extension rules), and a `StorageService` that signs the link (the only code that talks to storage).
- `src/config/`: the storage settings (Data and transaction behavior), checked at startup; `.env.example` and `render.yaml` list them.
- `src/app.module.ts`: import the module. `src/auth/permissions.ts`: unchanged (reuses `content:update`).
- `package.json`: one new dependency (Q2).
- Tests: `src/uploads/uploads.logic.spec.ts`, `test/uploads-admin.e2e-spec.ts`, the route audit list. `openapi.json` regenerated.

## API contract

Path under `/api/v1`, tag `Admin Uploads`, operationId `presignUpload`, standard error shape.

| Route                         | Body                                  | Answers                                 |
| ----------------------------- | ------------------------------------- | --------------------------------------- |
| `POST /admin/uploads/presign` | `{ purpose, contentType, sizeBytes }` | 201 `{ data }`; 400, 401, 403, 429, 503 |

`data` is `{ uploadUrl, fileUrl, expiresAt }`. The browser then sends the file with `PUT uploadUrl`, the header `Content-Type: <contentType>` and the file as the body. On success it puts `fileUrl` in the image list (`PUT /admin/{resource}/:id/images`).

## Data and transaction behavior

- No table, column or migration. Nothing is written to the database.
- New settings: `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_PUBLIC_URL` (the bucket's public `https://` address). All or none; required in production.
- The random id is a UUID, so two uploads never share a name.

## Authorization behavior

| Role                         | `POST /admin/uploads/presign` |
| ---------------------------- | ----------------------------- |
| `super_admin`, `operations`  | allowed (`content:update`)    |
| `admin`, `sales`, `accounts` | `403`                         |
| `customer`                   | `403`                         |

## Error behavior

| Case                                               | Status | Message                              |
| -------------------------------------------------- | ------ | ------------------------------------ |
| Missing or unknown field, bad value (AC-5 to AC-7) | 400    | `Validation failed`, names the field |
| Signed out                                         | 401    | standard                             |
| Role not allowed                                   | 403    | standard                             |
| Over the API's usual limit (60 requests a minute)  | 429    | standard                             |
| Storage settings empty (AC-8)                      | 503    | `File upload is not set up`          |

## Observability behavior

- One `info` line per link: user id, `purpose`, `contentType`, `sizeBytes`, the file key. Never the signed link or storage keys.
- A signing failure logs one `error` line (no secrets) and answers `503`.

## Assumptions

- Both candidate providers speak the S3 protocol, so the code and tests do not depend on the choice in Q1; only the settings differ.
- Tests replace `StorageService` with a fake. A unit test checks that the signed link carries the size and type and expires in 5 minutes, without calling storage.

## Migration and rollout notes

- Before production: create the bucket, make it publicly readable, allow `PUT` from the website's origins (bucket CORS), put the six settings in Render. A short setup guide goes in `docs/reference/storage-setup.md`.
- Files uploaded but never saved, or removed from a list, stay in storage. A later cleanup (M7) can delete files no image row points to.

## Open questions

- Q1 Storage provider. A: Cloudflare R2 (10 GB free, no download fees). B: Supabase Storage (1 GB free, 5 GB downloads a month, idle projects pause after a week). Recommend A.
- Q2 New dependency. A: `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` (the usual choice, documented by both providers). B: `aws4fetch` (very small, less known). Recommend A.
- Q3 Image lists keep accepting any `https://` URL (today's seed and pasted links still work), or only our storage address? A: any (recommended); B: only ours.

## Test evidence

Plan:

| AC         | Level | File                                  | Test name                                         |
| ---------- | ----- | ------------------------------------- | ------------------------------------------------- |
| AC-2       | unit  | `src/uploads/uploads.logic.spec.ts`   | `builds purpose/year/uuid.ext keys`               |
| AC-3, AC-4 | unit  | `src/uploads/storage.service.spec.ts` | `signs size and type, expires in 5 minutes`       |
| AC-1       | e2e   | `test/uploads-admin.e2e-spec.ts`      | `AC-1 gives an upload link`                       |
| AC-5–AC-7  | e2e   | `test/uploads-admin.e2e-spec.ts`      | `AC-5 to AC-7 refuses bad purpose, type and size` |
| AC-8       | e2e   | `test/uploads-admin.e2e-spec.ts`      | `AC-8 answers 503 when storage is not set up`     |
| AC-8       | unit  | `src/config/config.logic.spec.ts`     | `production needs all storage settings`           |
| AC-9       | e2e   | `test/uploads-admin.e2e-spec.ts`      | `AC-9 allows ops and super admin, 403 others`     |
| AC-10      | e2e   | `test/uploads-admin.e2e-spec.ts`      | `AC-10 logs one line without the signed link`     |
