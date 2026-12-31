/**
 * Rules for image upload links (spec M3-07). Pure: no Nest, no storage, no
 * clock; the caller passes the time and the random id in.
 */

/** What the photo is for; also the first folder of its file name. */
export const UPLOAD_PURPOSES = ['destination', 'trip', 'hotel', 'vehicle'] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

/** Every first folder: the photo purposes plus expense receipts (M6-02) and the gallery (M9-04). */
export type UploadFolder = UploadPurpose | 'expense' | 'gallery';

export const UPLOAD_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type UploadContentType = (typeof UPLOAD_CONTENT_TYPES)[number];

/** What the gallery takes (M9-04 AC-3). */
export const MEDIA_CONTENT_TYPES = [...UPLOAD_CONTENT_TYPES, 'video/mp4'] as const;
export type MediaContentType = (typeof MEDIA_CONTENT_TYPES)[number];

/** 5 MB, the largest photo staff may upload. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** How long an upload link works: 5 minutes. */
export const UPLOAD_LINK_SECONDS = 5 * 60;

/** 50 MB, the largest gallery video. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

/** 50 MB is slow on a phone connection, so its link works for 30 minutes. */
const VIDEO_LINK_SECONDS = 30 * 60;

export function maxBytesFor(contentType: MediaContentType): number {
  return contentType === 'video/mp4' ? MAX_VIDEO_BYTES : MAX_UPLOAD_BYTES;
}

export function uploadLinkSeconds(contentType: MediaContentType): number {
  return contentType === 'video/mp4' ? VIDEO_LINK_SECONDS : UPLOAD_LINK_SECONDS;
}

const EXTENSIONS: Record<MediaContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

export function extensionFor(contentType: MediaContentType): string {
  return EXTENSIONS[contentType];
}

export type UploadKeyInput = {
  purpose: UploadFolder;
  contentType: MediaContentType;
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

export function uploadExpiresAt(now: Date, seconds: number = UPLOAD_LINK_SECONDS): Date {
  return new Date(now.getTime() + seconds * 1000);
}

const UPLOADED_FILE_NAME =
  /^\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

const GALLERY_KEY =
  /^gallery\/\d{4}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|mp4)$/;

/** M9-04: the key of a file that came from a gallery upload link, else `null`. */
export function galleryKeyOf(publicUrl: string, url: string): string | null {
  const base = buildFileUrl(publicUrl, '');
  const key = url.startsWith(base) ? url.slice(base.length) : '';
  return GALLERY_KEY.test(key) ? key : null;
}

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
