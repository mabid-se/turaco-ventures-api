import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { LeadRequestType, LeadSource } from '../../generated/prisma/client.js';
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

  @ApiPropertyOptional({ enum: LeadSource, example: LeadSource.website })
  @IsOptional()
  @IsIn(Object.values(LeadSource))
  source?: LeadSource;

  @ApiPropertyOptional({ enum: LeadRequestType, example: LeadRequestType.trip })
  @IsOptional()
  @IsIn(Object.values(LeadRequestType))
  requestType?: LeadRequestType;

  @ApiPropertyOptional({
    description: '`me`, `none` or a user id',
    example: 'me',
  })
  @IsOptional()
  @Matches(ASSIGNEE_PATTERN, { message: 'assignee must be me, none or a user id' })
  assignee?: string;

  @ApiPropertyOptional({
    description: 'Matches the lead name or email, case-insensitively, or the phone digits',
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
