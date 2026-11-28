# M3-07 Image uploads: notes

## Storage providers (checked November 29th, 2026)

Open item 14 (`docs/reference/open-items.md`): choose Supabase Storage or Cloudflare R2 and confirm the free limits.

| Free plan    | Cloudflare R2                              | Supabase Storage                             |
| ------------ | ------------------------------------------ | -------------------------------------------- |
| Storage      | 10 GB a month                              | 1 GB (shared by the whole organisation)      |
| Downloads    | free, no limit                             | 5 GB a month, plus 5 GB served from cache    |
| Requests     | 1 million writes, 10 million reads a month | not limited separately                       |
| Idle         | never pauses                               | project pauses after 1 week without activity |
| Largest file | far above 5 MB                             | 50 MB                                        |
| Protocol     | S3-compatible                              | S3-compatible endpoint                       |

Why R2 is recommended: website photos are read far more often than they are written, and R2 charges nothing for downloads. A paused Supabase project would break every photo on the public site until someone wakes it. Cloudflare may ask for a payment card to turn R2 on, even on the free plan; check when creating the bucket.

Sources: https://developers.cloudflare.com/r2/pricing/, https://supabase.com/pricing, https://supabase.com/docs/guides/storage/serving/bandwidth

## Why the link fixes size and type (AC-4)

A presigned link is a URL that already carries a signature, so the browser can upload without our storage keys. When the API signs the `Content-Length` and `Content-Type` headers into the link, storage refuses a file of another size or type. R2 does not support the other method (a browser form "POST policy" with a size range), so the exact size is signed instead.

## Why `content:update`, not a new permission key

Uploading a photo is a step of editing a destination, trip, hotel or vehicle, so the same people may do it. M6 adds receipts, which other roles upload; that slice adds its own purpose and decides its permission.

## Decisions (owner)

None yet: Q1 to Q3 are open in the spec.
