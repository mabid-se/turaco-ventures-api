# M9-04 Gallery of photos and videos

Status: implemented
Repo: api
Related spec: `M3-07-uploads-presign`, `M9-09-private-receipts` (built first); web M9-04 (not written yet)
Drafted: December 31st, 2026
Approved: December 31st, 2026 (owner, in chat)
Notes: `docs/specs/M9/m9-04-gallery.notes.md`

## Goal

Staff see every photo and video of the website's Cloudflare storage in one place. They can search, upload, see where a file is used, use it again, hide it and remove it.

## Non-goals

- The private buckets (backups, signed stamp, private receipts) are never read or shown.
- No editing of photos (crop, resize) and no folders or albums.
- The gallery page and the "Choose from gallery" button are the web slice.

## Acceptance criteria

AC-1 Every file is listed
Given files uploaded on trip, destination, hotel or vehicle pages, in the gallery, or by hand in Cloudflare, when staff open the gallery, then all are listed, newest first, in pages. Files from before this slice are included.

AC-2 Search and filter
Given the list, when staff search, then files match by caption or by the name of a page that uses them ("Hunza"). They can filter by photo or video, used or not used, and hidden.

AC-3 Upload
Given a JPG, PNG or WebP up to 5 MB, or an MP4 up to 50 MB, when staff upload it in the gallery, then it is listed at once. The caption is optional and can be changed later.
Another type or a larger file is refused before the upload.

AC-4 Where it is used
Given a file, when staff open it, then they see each page that uses it: its kind, name and address in the admin.
This covers photo lists, attractions, and photos inside the texts of destinations, trips, vehicles and quotations.

AC-5 Use it again
Given a listed photo, when staff add it to another page, then that page is saved with the same file, without a new upload.

AC-6 Hide (Q1)
Given an admin or super admin, when they hide a file, then operations no longer see it in the gallery. They can show it again.

AC-7 Remove for good
Given a file that no page uses, when the super admin removes it, then it is deleted from Cloudflare and leaves the gallery. This cannot be undone.

AC-8 A file in use stays
Given a file that any page uses, archived pages included, when the super admin tries to remove it, then nothing is deleted and the answer names the pages.

AC-9 Receipts (Q4)
Given expense receipts still in the same bucket, when anyone uses the gallery, then receipts are never listed, found, hidden or removed there.

AC-10 Videos (Q2)
Given a video, when staff try to add it to a photo list, then it is refused with a clear message.

## Affected modules

- New `src/media/`: the routes, the rules in one pure file, the list from Cloudflare, and the search for uses.
- `src/uploads/` (list, check and delete a file), `src/common/images/` (AC-10), `src/auth/permissions.ts`, `src/audit/`.
- `prisma/schema.prisma`, `openapi.json`. No new package, and nothing for the owner to set up.

## API contract

| Method and path                       | Request                                                | Responses                                  |
| ------------------------------------- | ------------------------------------------------------ | ------------------------------------------ |
| `GET /admin/media`                    | `search`, `type`, `used`, `hidden`, `page`, `pageSize` | `200` page of files                        |
| `GET /admin/media/:id`                | none                                                   | `200` file with `uses`; `404`              |
| `POST /admin/media/upload`            | type, size                                             | `201` upload link and address; `400` `503` |
| `POST /admin/media`                   | the address, caption                                   | `201` file; `400` when it was not uploaded |
| `PATCH /admin/media/:id`              | caption                                                | `200` file; `404`                          |
| `POST /admin/media/:id/hide`, `/show` | none                                                   | `200` file; `404`                          |
| `DELETE /admin/media/:id`             | none                                                   | `204`; `404` `409` `503`                   |

A file has `id`, `url`, `type`, `sizeBytes`, `caption`, `uploadedAt`, `uploadedBy` (empty for old files), `hidden` and `usedCount`.

## Data and transaction behavior

- Migration `m9_04_media_file`: one new table and one new audit kind. It only adds.
- The list is compared with Cloudflare when the gallery is opened, at most once a minute. New files are added; files deleted by hand in Cloudflare are no longer shown.
- If Cloudflare does not answer, the gallery shows the last known list.
- "Used" is looked up at that moment, never stored, so it is always right. A photo taken off a page no longer counts.
- Removing checks the uses again just before deleting. The table row stays, marked as removed, so the history is kept.

## Authorization behavior

| Permission     | Who                                 | For                          |
| -------------- | ----------------------------------- | ---------------------------- |
| `media:read`   | super admin, admin, operations (Q3) | list and open                |
| `media:create` | super admin, admin, operations      | upload, caption              |
| `media:hide`   | super admin, admin                  | hide, show, see hidden files |
| `media:delete` | super admin                         | remove for good              |

Other staff and customers get `403`, a guest `401`. For operations a hidden file is `404`.

## Error behavior

| Case                            | Answer                                                    |
| ------------------------------- | --------------------------------------------------------- |
| Removing a file in use          | `409` "This file is used on: Hunza Valley, Skardu 5 days" |
| Cloudflare fails while removing | `503` "The file was not removed. Try again later"         |
| A video in a photo list         | `400` "Choose a photo, not a video"                       |
| Storage is not set up           | `503` for uploads and removing                            |

## Observability behavior

- Hiding, showing and removing are written to the audit log with the person and the file's name in storage.
- Uploads are logged with the file and actor id. A failed comparison with Cloudflare logs a warning.

## Assumptions

- Files have random names, so old files are found by their page's name until someone adds a caption.
- A video's upload link works for 30 minutes, because 50 MB is slow on a phone connection. A photo's stays 5 minutes.
- The tests use a fake storage. The owner checks the real one once, at the end.

## Open questions

None. The answers are below.

## Decisions (owner, December 31st, 2026)

- Q1 A: hiding a file changes only the gallery, never a page that shows it.
- Q2 A: videos stay in the gallery for now; showing them on pages is a later slice.
- Q3 A: only super admin, admin and operations open the gallery.
- Q4 A: expense receipts are never in the gallery.

## Build notes

- Files uploaded by hand in Cloudflare are listed when they are JPG, PNG, WebP or MP4; other kinds are left out.
- "Uploaded by" is known only for uploads in the gallery, not for photos added on a trip or hotel page.
- A file is matched by its name in the bucket, not its full address, so uses are still found after the public address changes.
- A video is refused for an attraction's photo too, not only in photo lists.
- Someone could add a photo to a page in the same second it is removed. The page would then show an empty photo.

## Test evidence

Built December 31st, 2026 on branch `M9-04-Gallery`, tests first. Red: the module, routes, permissions and table did not exist. Green: see `docs/PROGRESS.md`.

| AC         | Level       | File                                                      | Test                                      |
| ---------- | ----------- | --------------------------------------------------------- | ----------------------------------------- |
| AC-1, AC-9 | unit + HTTP | `src/media/media.logic.spec.ts`, `test/media.e2e-spec.ts` | old and new files, receipts left out      |
| AC-2       | HTTP        | `test/media.e2e-spec.ts`                                  | caption, page name, each filter           |
| AC-3       | unit + HTTP | `src/uploads/uploads.logic.spec.ts`, same HTTP file       | sizes, types, listed at once              |
| AC-4, AC-5 | HTTP        | `test/media.e2e-spec.ts`                                  | each kind of page, text photos, use again |
| AC-6       | HTTP        | `test/media.e2e-spec.ts`                                  | hide and show by role                     |
| AC-7, AC-8 | HTTP        | `test/media-remove.e2e-spec.ts`                           | removed, in use, archived, storage fails  |
| AC-10      | unit + HTTP | `src/common/images/image-list.logic.spec.ts`, media file  | video refused                             |
| Roles      | HTTP        | `test/role-matrix.e2e-spec.ts`                            | every role and guest                      |
