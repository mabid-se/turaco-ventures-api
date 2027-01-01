# Photo storage setup: Cloudflare R2

Status: implemented (spec `M3-07-uploads-presign`, November 29th, 2026)
Applies to: `turaco-api` (local `.env` and Render)

This guide creates the place where staff photos (destinations, trips, hotels,
vehicles) are stored, and gives the API the six settings it needs to hand out
upload links. It takes about 20 minutes and is done once.

> **Do this before the M3-07 code reaches `main`.** Production refuses to start
> without the six settings. If they are missing, the Render deploy fails and the
> previous version keeps serving. Fill them in first (section 6), then merge.

---

## 1. How it works

```text
Admin page ──(1) "I want to upload a 812 KB JPEG for a trip"──► turaco-api
           ◄─(2) uploadUrl (works 5 minutes) + fileUrl ────────
           │
           └─(3) PUT the file to uploadUrl ──► Cloudflare R2 (the bucket)
           │
           └─(4) PUT /admin/trips/:id/images with fileUrl ──► turaco-api
                                                               (saves the URL)

Website visitors load the photo from fileUrl (the bucket's public address).
```

The API never receives the file itself, and the browser never sees the R2 keys.
The upload link is signed for one exact size and type, so R2 refuses any other
file.

You create these six values:

| Variable                    | What it is                                                        | Example                                    |
| --------------------------- | ----------------------------------------------------------------- | ------------------------------------------ |
| `STORAGE_ENDPOINT`          | The R2 address the API signs links for (contains your account id) | `https://1a2b3c….r2.cloudflarestorage.com` |
| `STORAGE_REGION`            | Always `auto` for R2                                              | `auto`                                     |
| `STORAGE_BUCKET`            | The bucket (folder of files) name                                 | `turaco-images`                            |
| `STORAGE_ACCESS_KEY_ID`     | Like a username for the API's access to the bucket                | `e5f6…` (32 characters)                    |
| `STORAGE_SECRET_ACCESS_KEY` | The matching password. Shown **once**. Never share or commit it   | `9a8b…` (64 characters)                    |
| `STORAGE_PUBLIC_URL`        | Where the website loads photos from                               | `https://pub-1234….r2.dev`                 |

Free plan (checked November 29th, 2026): 10 GB stored, 1 million uploads and
10 million reads a month, and no charge for downloads. About 10,000 photos of
1 MB fit in 10 GB.

---

## 2. Turn on R2

1. Sign in at <https://dash.cloudflare.com> (create a free account with the
   business email if there is none).
2. In the left menu open **R2 Object Storage** (under Storage & databases).
3. Click **Purchase R2 Plan** or **Get started**, and confirm the free plan.
   Cloudflare may ask for a payment card even on the free plan; you are only
   charged if usage goes over the free amounts above.

---

## 3. Create two buckets

One for production and one for your own computer, so testing never touches
real photos.

1. R2 Object Storage → **Create bucket**.
2. Name: `turaco-images`. Location: **Automatic** (or the hint
   **Asia-Pacific**, closest to Pakistan). Storage class: **Standard** (the
   free plan only covers Standard).
3. Click **Create bucket**.
4. Repeat with the name `turaco-images-dev`.

---

## 4. Make each bucket publicly readable

The website shows photos straight from the bucket, so anyone may **read**
them. Only the API's signed links can **write**.

For each bucket:

1. Open the bucket → **Settings** → **Public Development URL** (called
   "R2.dev subdomain" on older screens) → **Enable**. Type `allow` when asked.
2. Copy the address it shows, for example `https://pub-1234abcd.r2.dev`. That
   is `STORAGE_PUBLIC_URL` for this bucket (no slash at the end).

Later, when the business has its own domain: Cloudflare limits how much
traffic the `r2.dev` address may serve and says it is meant for testing.
Connect a custom domain (bucket → Settings → **Custom Domains**, for example
`images.turacoventures.pk`; the domain must use Cloudflare DNS), then change
`STORAGE_PUBLIC_URL` in Render. Keep the `r2.dev` address switched on: photos
saved before the change still point at it.

---

## 5. Allow uploads from the website (CORS)

Browsers block an upload to another site unless that site allows it. This
rule lets the admin pages send files to the bucket.

1. Open `turaco-images` → **Settings** → **CORS Policy** → **Add CORS policy**.
2. Paste this, then **Save**:

```json
[
  {
    "AllowedOrigins": ["https://turacoventures.vercel.app"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

3. Do the same on `turaco-images-dev` with
   `"AllowedOrigins": ["http://localhost:3000"]`.

Origins are just the scheme and host (and port), with no slash at the end.
When the website moves to its own domain, add that origin here too, as you do
for `CORS_ORIGINS` in Render.

---

## 6. Create the keys (one pair per bucket)

1. R2 Object Storage overview → **Manage API tokens** (also under Account
   details) → **Create API token** (an Account API token).
2. Name: `turaco-api production`.
3. Permissions: **Object Read & Write**.
4. Specify bucket(s): **Apply to specific buckets only** → `turaco-images`.
5. TTL: **Forever**. Leave the IP filter empty (Render's addresses change).
6. Click **Create API Token**. The next page shows:
   - **Access Key ID** → `STORAGE_ACCESS_KEY_ID`
   - **Secret Access Key** → `STORAGE_SECRET_ACCESS_KEY` (copy it now: it is
     never shown again)
   - the **S3 endpoint** `https://<account id>.r2.cloudflarestorage.com` →
     `STORAGE_ENDPOINT` (the account part only, without the bucket name)
7. Repeat with the name `turaco-api development`, bucket `turaco-images-dev`.

Each key pair can only touch its own bucket, so a leaked development key can
never change production photos.

**Render** (production): service `turaco-api` → **Environment** → set the five
`sync: false` values (`STORAGE_REGION` is already `auto` in `render.yaml`):

| Key                         | Value                                             |
| --------------------------- | ------------------------------------------------- |
| `STORAGE_ENDPOINT`          | the S3 endpoint from step 6                       |
| `STORAGE_BUCKET`            | `turaco-images`                                   |
| `STORAGE_ACCESS_KEY_ID`     | the production Access Key ID                      |
| `STORAGE_SECRET_ACCESS_KEY` | the production Secret Access Key                  |
| `STORAGE_PUBLIC_URL`        | the `turaco-images` public address from section 4 |

Click **Save changes** (not "Save, rebuild and deploy" yet if the M3-07 code is
not merged; either is fine once it is).

**Your computer** (development): in `.env`, fill all six (open it yourself;
the agent does not read `.env`):

```dotenv
STORAGE_ENDPOINT="https://<account id>.r2.cloudflarestorage.com"
STORAGE_REGION="auto"
STORAGE_BUCKET="turaco-images-dev"
STORAGE_ACCESS_KEY_ID="<development Access Key ID>"
STORAGE_SECRET_ACCESS_KEY="<development Secret Access Key>"
STORAGE_PUBLIC_URL="https://pub-<dev id>.r2.dev"
```

All six or none: with only some of them the API refuses to start and names
the missing ones. With none it starts, and the upload route answers `503`.

---

## 7. Check it works (local)

1. `npm run start:dev`, sign in on the website as operations or super admin.
2. Open <http://localhost:4000/api/docs>, find **Admin Uploads** →
   `POST /admin/uploads/presign`. Send (use the real size of a photo on your
   computer: right-click → Properties → "Size", the number in bytes):

   ```json
   { "purpose": "trip", "contentType": "image/jpeg", "sizeBytes": 812000 }
   ```

3. Copy `uploadUrl` from the answer and, within 5 minutes, run in PowerShell
   (`curl.exe`, not the PowerShell `curl` alias):

   ```powershell
   curl.exe -X PUT -H "Content-Type: image/jpeg" --data-binary "@C:\path\to\photo.jpg" "<uploadUrl>"
   ```

   No output means success. A `403` with `SignatureDoesNotMatch` means the
   size or type did not match what you sent in step 2.

4. Open `fileUrl` in the browser: the photo shows.
5. In Cloudflare, `turaco-images-dev` → **Objects** shows `trip/2026/<id>.jpg`.

---

## 8. Day to day

- **Usage:** R2 Object Storage overview shows storage used and operations this
  month. Check it once a month against the free amounts in section 1.
- **Unused files:** a photo uploaded but never saved, or later removed from an
  image list, stays in the bucket. A later cleanup (M7) can delete files no
  image row points to.
- **Rotating a key:** create a new token (section 6), update Render and `.env`,
  then delete the old token under Manage API tokens.
- **A key leaked:** delete that token at once (uploads stop working), then
  create a new one as above.

---

### If something goes wrong

| You see                                    | Fix                                                              |
| ------------------------------------------ | ---------------------------------------------------------------- |
| `503` or "Uploads are not set up yet"      | Fill the six settings in `.env` and restart the API              |
| The API does not start and names settings  | Some of the six are empty: fill all six                          |
| Upload blocked in the browser (CORS error) | Section 5 on the right bucket; no slash at the end of the origin |
| New public photo address                   | Add it to the website's `IMAGE_HOSTS` too                        |

---

## 9. The private bucket for the signed stamp (M9-11)

Receipts carry the company stamp with the owner's signature. That file must
never be in a public bucket, so it has its own bucket and its own key. Until
this is done, receipts are made with the unsigned stamp.

1. R2 Object Storage → **Create bucket** → name `turaco-private`, location
   **Automatic**. Leave **Public Development URL** and **Custom Domains** off.
2. Open the bucket → **Upload** → `docs/signatures/stamp-b-signed.svg` from your
   computer. Keep the name `stamp-b-signed.svg`.
3. **Manage API tokens** → **Create API token**: name `turaco-api private`,
   permission **Object Read only**, only the bucket `turaco-private`, TTL
   **Forever**. Copy both keys.
4. Render → `turaco-api` → **Environment**: set `PRIVATE_STORAGE_BUCKET`
   (`turaco-private`), `PRIVATE_STORAGE_ACCESS_KEY_ID` and
   `PRIVATE_STORAGE_SECRET_ACCESS_KEY`, then **Save, rebuild and deploy**.
5. Check: sign in as super admin or admin and download any receipt. It shows the
   signature, and no longer says "needs no signature".

- **All three or none:** with only some of them the API refuses to start. It also
  refuses the photo bucket's name here.
- **Look at the file in use:** `GET /admin/receipt-stamp` gives a link that works
  for 5 minutes (super admin and admin only). Do not share the link.
- **New signature:** upload a new file with the same name, then restart the
  service. The app keeps the old one in memory until then.
- **Still unsigned?** Render's log says why: look for `Signed stamp not used`.

---

## 10. The private bucket for expense receipts (M9-09)

Do this only when the website part of M9-09 is live. Before that, the website
cannot show receipts from this bucket. Until it is done, receipts work as before.

**Make the bucket**

1. R2 Object Storage → **Create bucket** → name `turaco-receipts`, location
   **Automatic**. Leave **Public Development URL** and **Custom Domains** off.
2. Bucket → **Settings** → **CORS Policy**: paste the same rule as in section 5.
3. **Manage API tokens** → **Create API token**: name `turaco-api receipts`,
   permission **Object Read & Write**, only the bucket `turaco-receipts`, TTL
   **Forever**. Copy both keys.
4. Render → `turaco-api` → **Environment**: set `RECEIPTS_STORAGE_BUCKET`
   (`turaco-receipts`), `RECEIPTS_STORAGE_ACCESS_KEY_ID` and
   `RECEIPTS_STORAGE_SECRET_ACCESS_KEY`, then **Save, rebuild and deploy**.
5. Check: add a test expense with a receipt photo and open the photo.

**Move the old receipts (once)**

1. Open a new PowerShell window in the API folder.
2. Set these with the values from Render, so your computer's own settings are not
   used (`DIRECT_URL` is the production direct URL from Neon):

   ```powershell
   $env:DIRECT_URL = "<production direct URL>"
   $env:STORAGE_ENDPOINT = "<from Render>"
   $env:STORAGE_REGION = "auto"
   $env:STORAGE_BUCKET = "turaco-images"
   $env:STORAGE_ACCESS_KEY_ID = "<from Render>"
   $env:STORAGE_SECRET_ACCESS_KEY = "<from Render>"
   $env:RECEIPTS_STORAGE_BUCKET = "turaco-receipts"
   $env:RECEIPTS_STORAGE_ACCESS_KEY_ID = "<from step 3>"
   $env:RECEIPTS_STORAGE_SECRET_ACCESS_KEY = "<from step 3>"
   ```

3. Run `npm run receipts:move`. It only counts, and names the bucket: check that
   it says `turaco-images`.
4. Run `npm run receipts:move -- --apply`. Each photo is copied, checked, and only
   then removed from the public bucket.
5. If it lists some as not moved, run step 4 again. Nothing is lost.
6. Close the window, so the values are gone.
7. Check: open an old expense's receipt on the website.

- **All three settings or none:** with only some of them the API refuses to start.
- **Do not empty the settings again** after receipts are in the bucket: they would
  not open until the settings are back.
