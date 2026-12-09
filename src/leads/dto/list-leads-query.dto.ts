import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { LeadRequestType, LeadSource } from '../../generated/prisma/client.js';
import {
  FILTER_MODES,
  LEAD_SORT_FIELDS,
  SORT_ORDERS,
  type FilterMode,
  type LeadSortField,
  type SortOrder,
} from '../lead-list.logic.js';
import { LEAD_STATUSES, type LeadStatusValue } from '../leads.logic.js';

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/** A single value or a repeated param (`?status=new&status=quoted`) becomes a list. */
function toArray({ value }: { value: unknown }): unknown {
  if (value === undefined) {
    return undefined;
  }
  return Array.isArray(value) ? value : [value];
}

const MAX_ASSIGNEE_VALUES = 20;

const MODE_DESCRIPTION = '`include` (default) or `exclude` the values sent for this filter';

/** M4-14: an insights "other" link sends the top 10 plus `none`, so 20 leaves room. */
const MAX_TRIP_OR_CITY_VALUES = 20;

const TRIP_PATTERN = /^(none|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const ASSIGNEE_PATTERN =
  /^(me|none|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export class ListLeadsQueryDto {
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
    description: 'One or more statuses; any of them matches',
    enum: [...LEAD_STATUSES],
    isArray: true,
    example: ['new', 'in_discussion'],
  })
  @IsOptional()
  @Transform(toArray)
  @IsIn(LEAD_STATUSES, { each: true })
  status?: LeadStatusValue[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES, example: 'include' })
  @IsOptional()
  @IsIn(FILTER_MODES)
  statusMode?: FilterMode;

  @ApiPropertyOptional({
    description: 'One or more sources; any of them matches',
    enum: LeadSource,
    isArray: true,
    example: [LeadSource.website],
  })
  @IsOptional()
  @Transform(toArray)
  @IsIn(Object.values(LeadSource), { each: true })
  source?: LeadSource[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES, example: 'include' })
  @IsOptional()
  @IsIn(FILTER_MODES)
  sourceMode?: FilterMode;

  @ApiPropertyOptional({
    description: 'One or more request types; any of them matches',
    enum: LeadRequestType,
    isArray: true,
    example: [LeadRequestType.trip],
  })
  @IsOptional()
  @Transform(toArray)
  @IsIn(Object.values(LeadRequestType), { each: true })
  requestType?: LeadRequestType[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES, example: 'include' })
  @IsOptional()
  @IsIn(FILTER_MODES)
  requestTypeMode?: FilterMode;

  @ApiPropertyOptional({
    description: 'One or more of `me`, `none` (unassigned) or a user id; any of them matches',
    type: [String],
    example: ['me', 'none'],
  })
  @IsOptional()
  @Transform(toArray)
  @ArrayMaxSize(MAX_ASSIGNEE_VALUES)
  @Matches(ASSIGNEE_PATTERN, { each: true, message: 'assignee must be me, none or a user id' })
  assignee?: string[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES, example: 'include' })
  @IsOptional()
  @IsIn(FILTER_MODES)
  assigneeMode?: FilterMode;

  @ApiPropertyOptional({
    description:
      "M4-14: one or more trip ids or `none` (no trip); any of them matches the lead's trip",
    type: [String],
    example: ['none'],
  })
  @IsOptional()
  @Transform(toArray)
  @ArrayMaxSize(MAX_TRIP_OR_CITY_VALUES)
  @Matches(TRIP_PATTERN, { each: true, message: 'trip must be none or a trip id' })
  trip?: string[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES, example: 'include' })
  @IsOptional()
  @IsIn(FILTER_MODES)
  tripMode?: FilterMode;

  @ApiPropertyOptional({
    description:
      "M4-14: one or more of the lead's own cities, exact after trimming, any case, or `none` (no city). Unlike `city`, `Lahore` never finds `Lahore Cantt`",
    type: [String],
    example: ['Lahore'],
  })
  @IsOptional()
  @Transform(toArray)
  @ArrayMaxSize(MAX_TRIP_OR_CITY_VALUES)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  cityIs?: string[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES, example: 'include' })
  @IsOptional()
  @IsIn(FILTER_MODES)
  cityIsMode?: FilterMode;

  @ApiPropertyOptional({
    description: 'Sort by received on (default), name or travel dates',
    enum: LEAD_SORT_FIELDS,
    example: 'received_on',
  })
  @IsOptional()
  @IsIn(LEAD_SORT_FIELDS)
  sort?: LeadSortField;

  @ApiPropertyOptional({
    description:
      'Sort order. Default: newest first for received on, A to Z and soonest first otherwise',
    enum: SORT_ORDERS,
    example: 'desc',
  })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order?: SortOrder;

  @ApiPropertyOptional({
    description:
      'Matches the lead name or email, case-insensitively, the phone digits, or the lead number (`TV 2611.58`, `2611.58`)',
    example: 'ayesha',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    description: "The lead's own city (where the customer lives), contains, any case",
    example: 'Lahore',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({
    description:
      'Where the customer wants to go: destination, trip destinations, a chosen hotel destination or the typed text',
    example: 'Naran',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  destination?: string;

  @ApiPropertyOptional({
    description: 'Lead received on or after this Pakistan day',
    example: '2026-11-01',
    format: 'date',
  })
  @IsOptional()
  @IsString()
  createdFrom?: string;

  @ApiPropertyOptional({
    description: 'Lead received on or before this Pakistan day',
    example: '2026-11-30',
    format: 'date',
  })
  @IsOptional()
  @IsString()
  createdTo?: string;

  @ApiPropertyOptional({
    description: 'Travel start date on or after this day',
    example: '2026-12-01',
    format: 'date',
  })
  @IsOptional()
  @IsString()
  travelFrom?: string;

  @ApiPropertyOptional({
    description: 'Travel start date on or before this day',
    example: '2027-01-31',
    format: 'date',
  })
  @IsOptional()
  @IsString()
  travelTo?: string;
}
