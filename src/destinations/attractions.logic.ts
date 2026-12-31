import {
  isHttpsUrl,
  isVideoUrl,
  VIDEO_AS_PHOTO_MESSAGE,
} from '../common/images/image-list.logic.js';
import type { DestinationFieldIssue, DestinationWriteResult } from './destination.types.js';

export type AttractionWriteInput = {
  id?: string;
  name: string;
  description: string;
  imageUrl?: string | null;
};
export type CleanAttraction = {
  id?: string;
  name: string;
  description: string;
  imageUrl: string | null;
};

function imageIssues(imageUrl: string | null | undefined, field: string) {
  if (imageUrl === undefined || imageUrl === null) return [];
  const issues: Array<{ field: string; message: string }> = [];
  if (!isHttpsUrl(imageUrl)) issues.push({ field, message: 'Use an https:// image address' });
  if (isVideoUrl(imageUrl)) issues.push({ field, message: VIDEO_AS_PHOTO_MESSAGE });
  if (imageUrl.length > 2048) {
    issues.push({ field, message: 'imageUrl must be at most 2048 characters' });
  }
  return issues;
}

function validateAttractionRow(row: AttractionWriteInput, index: number): DestinationFieldIssue[] {
  const issues: DestinationFieldIssue[] = [];
  const name = row.name.trim();
  const description = row.description.trim();
  if (name.length === 0 || name.length > 120) {
    issues.push({
      field: `attractions.${index}.name`,
      message: 'name must be 1 to 120 characters',
    });
  }
  if (description.length === 0 || description.length > 1000) {
    issues.push({
      field: `attractions.${index}.description`,
      message: 'description must be 1 to 1000 characters',
    });
  }
  issues.push(...imageIssues(row.imageUrl, `attractions.${index}.imageUrl`));
  return issues;
}

export function cleanAttractionInputs(
  rows: readonly AttractionWriteInput[],
): DestinationWriteResult<CleanAttraction[]> {
  const cleaned: CleanAttraction[] = [];
  const issues = rows.flatMap((row, index) => {
    cleaned.push({
      ...row,
      name: row.name.trim(),
      description: row.description.trim(),
      imageUrl: row.imageUrl?.trim() || null,
    });
    return validateAttractionRow(row, index);
  });
  return issues.length > 0 ? { ok: false, issues } : { ok: true, data: cleaned };
}
