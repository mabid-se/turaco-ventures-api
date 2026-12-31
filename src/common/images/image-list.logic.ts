/** Pure normalization and duplicate checks for ordered image lists. */

export type ImageInput = { url: string; caption?: string | null };
export type ImageFieldIssue = { field: string; message: string };
export type CleanImageResult =
  | { ok: true; value: { url: string; caption: string | null } }
  | { ok: false; issue: ImageFieldIssue };
export type ImageRowInput = ImageInput & { id?: string };
export type CleanImageRow = { id?: string; url: string; caption: string | null };
export type CleanImageListResult =
  { ok: true; data: CleanImageRow[] } | { ok: false; issues: ImageFieldIssue[] };

export function isHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

export const VIDEO_AS_PHOTO_MESSAGE = 'Choose a photo, not a video';

/** M9-04 AC-10: the gallery holds videos too, which photo lists cannot show. */
export function isVideoUrl(value: string): boolean {
  return /\.mp4($|[?#])/i.test(value);
}

export function cleanImageInput(input: ImageInput): CleanImageResult {
  const url = input.url.trim();
  if (url.length > 2048 || !isHttpsUrl(url)) {
    return { ok: false, issue: { field: 'url', message: 'Use an https:// image address' } };
  }
  if (isVideoUrl(url)) {
    return { ok: false, issue: { field: 'url', message: VIDEO_AS_PHOTO_MESSAGE } };
  }
  const caption = input.caption?.trim() ?? '';
  if (caption.length > 200) {
    return {
      ok: false,
      issue: { field: 'caption', message: 'caption must be at most 200 characters' },
    };
  }
  return { ok: true, value: { url, caption: caption.length === 0 ? null : caption } };
}

export function findDuplicateImageUrls(rows: readonly { url: string }[]): ImageFieldIssue[] {
  const seen = new Set<string>();
  const issues: ImageFieldIssue[] = [];
  rows.forEach((row, index) => {
    if (seen.has(row.url)) {
      issues.push({ field: `images.${index}.url`, message: 'This image is already in the list' });
    }
    seen.add(row.url);
  });
  return issues;
}

/** Cleans every row of a sent image list; issues carry the row position (`images.<n>.<field>`). */
export function cleanImageList(rows: readonly ImageRowInput[]): CleanImageListResult {
  const cleaned: CleanImageRow[] = [];
  const issues: ImageFieldIssue[] = [];
  rows.forEach((row, index) => {
    const result = cleanImageInput(row);
    if (!result.ok) {
      issues.push({
        field: `images.${index}.${result.issue.field}`,
        message: result.issue.message,
      });
      return;
    }
    cleaned.push(row.id === undefined ? result.value : { id: row.id, ...result.value });
  });
  issues.push(...findDuplicateImageUrls(rows.map((row) => ({ url: row.url.trim() }))));
  return issues.length > 0 ? { ok: false, issues } : { ok: true, data: cleaned };
}
