/**
 * Gallery rules (spec M9-04). Pure: no Nest, no storage, no database.
 */

export const MEDIA_TYPES = ['photo', 'video'] as const;
export type MediaTypeValue = (typeof MEDIA_TYPES)[number];

export const MEDIA_USE_KINDS = ['destination', 'trip', 'hotel', 'vehicle', 'quotation'] as const;
export type MediaUseKind = (typeof MEDIA_USE_KINDS)[number];

/** A page that shows a file, and its address in the admin. */
export type PageUse = { kind: MediaUseKind; name: string; path: string; isArchived: boolean };

export const MEDIA_NOT_FOUND_MESSAGE = 'File not found';
export const UPLOAD_FIRST_MESSAGE = 'Upload the file first';
export const NOT_REMOVED_MESSAGE = 'The file was not removed. Try again later';
export const HIDDEN_NOT_ALLOWED_MESSAGE = 'Only an admin sees hidden files';

/** Q4 A: receipts are never in the gallery. */
const RECEIPTS_FOLDER = 'expense/';
const NAMES_SHOWN = 5;

/** `null` for a file the gallery does not list. */
export function mediaTypeOf(key: string): MediaTypeValue | null {
  if (key.startsWith(RECEIPTS_FOLDER)) return null;
  if (/\.(jpe?g|png|webp)$/i.test(key)) return 'photo';
  return /\.mp4$/i.test(key) ? 'video' : null;
}

/** The public address; names given by hand may hold spaces and signs. */
export function fileUrlOf(publicUrl: string, key: string): string {
  return `${publicUrl}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * The file's name in the bucket, whatever the host: the public address may change
 * (docs/reference/storage-setup.md, section 4) while old pages keep the old one.
 */
export function fileKeyOf(url: string): string | null {
  try {
    return decodeURIComponent(new URL(url).pathname.slice(1));
  } catch {
    return null;
  }
}

/** Every address in a text, for example the photos in a trip's description. */
export function addressesIn(text: string): string[] {
  return text.match(/https:\/\/[^\s"'<>]+/g) ?? [];
}

export type FoundAddress = { url: string; page: PageUse };

/** File name to the pages that use it, each page once. */
export function buildUseIndex(found: readonly FoundAddress[]): Map<string, PageUse[]> {
  const index = new Map<string, Map<string, PageUse>>();
  for (const { url, page } of found) {
    const key = fileKeyOf(url);
    if (key === null || key === '') continue;
    const pages = index.get(key) ?? new Map<string, PageUse>();
    if (!pages.has(page.path)) pages.set(page.path, page);
    index.set(key, pages);
  }
  return new Map([...index].map(([key, pages]) => [key, [...pages.values()]]));
}

export function inUseMessage(uses: readonly PageUse[]): string {
  const names = uses
    .slice(0, NAMES_SHOWN)
    .map(({ name, isArchived }) => (isArchived ? `${name} (archived)` : name));
  const more = uses.length > NAMES_SHOWN ? ` and ${uses.length - NAMES_SHOWN} more` : '';
  return `This file is used on: ${names.join(', ')}${more}`;
}
