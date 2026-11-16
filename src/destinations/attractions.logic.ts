import { isHttpsUrl } from '../common/images/image-list.logic.js';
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
  if (row.imageUrl != null && !isHttpsUrl(row.imageUrl)) {
    issues.push({
      field: `attractions.${index}.imageUrl`,
      message: 'Use an https:// image address',
    });
  }
  if (row.imageUrl !== undefined && row.imageUrl !== null && row.imageUrl.length > 2048) {
    issues.push({
      field: `attractions.${index}.imageUrl`,
      message: 'imageUrl must be at most 2048 characters',
    });
  }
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
