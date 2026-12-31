/**
 * Rules for image upload links (spec M3-07). Pure: no Nest, no storage, no
 * clock; the caller passes the time and the random id in.
 */

/** What the photo is for; also the first folder of its file name. */
export const UPLOAD_PURPOSES = ['destination', 'trip', 'hotel', 'vehicle'] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

/** Every first folder: the photo purposes plus expense receipts (M6-02, own upload route). */
export type UploadFolder = UploadPurpose | 'expense';

export const UPLOAD_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type UploadContentType = (typeof UPLOAD_CONTENT_TYPES)[number];

/** 5 MB, the largest photo staff may upload. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** How long an upload link works: 5 minutes. */
export const UPLOAD_LINK_SECONDS = 5 * 60;

const EXTENSIONS: Record<UploadContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function extensionFor(contentType: UploadContentType): string {
  return EXTENSIONS[contentType];
}

export type UploadKeyInput = {
  purpose: UploadFolder;
  contentType: UploadContentType;
  now: Date;
  /** A random UUID; the staff member's own file name is never used. */
  id: string;
};

/** `<purpose>/<UTC year>/<uuid>.<ext>`, for example `trip/2026/7b0c….jpg`. */
export function buildUploadKey(input: UploadKeyInput): string {
  const year = input.now.getUTCFullYear();
  return `${input.purpose}/${year}/${input.id}.${extensionFor(input.contentType)}`;
}

/** The address the website shows the photo from once it is uploaded. */
export function buildFileUrl(publicUrl: string, key: string): string {
  return `${publicUrl.replace(/\/+$/, '')}/${key}`;
}

export function uploadExpiresAt(now: Date): Date {
  return new Date(now.getTime() + UPLOAD_LINK_SECONDS * 1000);
}

const UPLOADED_FILE_NAME =
  /^\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

const RECEIPT_KEY =
  /\/(expense\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp))$/;

/** M9-09: `expense/2026/<uuid>.jpg`, the same in the old and the private bucket. */
export function receiptKeyOf(url: string): string | null {
  return RECEIPT_KEY.exec(url)?.[1] ?? null;
}

/** True when `url` is a file our upload links make, in `folder` (for example a receipt photo). */
export function isUploadedFileUrl(publicUrl: string, folder: UploadFolder, url: string): boolean {
  const prefix = `${publicUrl.replace(/\/+$/, '')}/${folder}/`;
  return url.startsWith(prefix) && UPLOADED_FILE_NAME.test(url.slice(prefix.length));
}
