import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { STAFF_ROLES, type StaffRole } from '../../auth/permissions.js';
import { FILTER_MODES, type FilterMode } from '../../leads/lead-list.logic.js';
import { STAFF_STATUSES, type StaffStatus } from '../staff-list.logic.js';

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/** A single value or a repeated param (`?role=sales&role=admin`) becomes a list. */
function toArray({ value }: { value: unknown }): unknown {
  if (value === undefined) {
    return undefined;
  }
  return Array.isArray(value) ? value : [value];
}

const MODE_DESCRIPTION = '`include` (default) or `exclude` the values sent for this filter';

export class ListStaffQueryDto {
  @ApiPropertyOptional({ description: 'Page number, starting at 1', example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    description: 'Rows per page',
    example: DEFAULT_PAGE_SIZE,
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({
    description: 'One or more staff roles; any of them matches',
    enum: STAFF_ROLES,
    isArray: true,
    example: ['sales', 'admin'],
  })
  @IsOptional()
  @Transform(toArray)
  @IsIn(STAFF_ROLES, { each: true })
  role?: StaffRole[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES, example: 'include' })
  @IsOptional()
  @IsIn(FILTER_MODES)
  roleMode?: FilterMode;

  @ApiPropertyOptional({
    description: '`active`, `deactivated` or both; any of them matches',
    enum: STAFF_STATUSES,
    isArray: true,
    example: ['active'],
  })
  @IsOptional()
  @Transform(toArray)
  @IsIn(STAFF_STATUSES, { each: true })
  status?: StaffStatus[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES, example: 'include' })
  @IsOptional()
  @IsIn(FILTER_MODES)
  statusMode?: FilterMode;

  @ApiPropertyOptional({
    description:
      'Matches the name or the email (case-insensitive), or the main phone however it is typed (`0300 1112233`, `+92 300 1112233`)',
    example: 'ayesha',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
