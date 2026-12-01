import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { QuotationLevel, QuotationStatus, QuotationType } from '../../generated/prisma/client.js';
import { FILTER_MODES, type FilterMode } from '../../leads/lead-list.logic.js';

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/** A single value or a repeated param (`?status=draft&status=sent`) becomes a list. */
function toArray({ value }: { value: unknown }): unknown {
  if (value === undefined) {
    return undefined;
  }
  return Array.isArray(value) ? value : [value];
}

const MODE_DESCRIPTION = '`include` (default) or `exclude` the values sent for this filter';

export class ListQuotationsQueryDto {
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

  @ApiPropertyOptional({ format: 'uuid', description: 'Only the quotations of this lead' })
  @IsOptional()
  @IsUUID()
  leadId?: string;

  @ApiPropertyOptional({ enum: QuotationStatus, isArray: true, description: 'Any of them matches' })
  @IsOptional()
  @Transform(toArray)
  @IsEnum(QuotationStatus, { each: true })
  status?: QuotationStatus[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES })
  @IsOptional()
  @IsIn(FILTER_MODES)
  statusMode?: FilterMode;

  @ApiPropertyOptional({ enum: QuotationType, isArray: true, description: 'Any of them matches' })
  @IsOptional()
  @Transform(toArray)
  @IsEnum(QuotationType, { each: true })
  type?: QuotationType[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES })
  @IsOptional()
  @IsIn(FILTER_MODES)
  typeMode?: FilterMode;

  @ApiPropertyOptional({ enum: QuotationLevel, isArray: true, description: 'Any of them matches' })
  @IsOptional()
  @Transform(toArray)
  @IsEnum(QuotationLevel, { each: true })
  level?: QuotationLevel[];

  @ApiPropertyOptional({ description: MODE_DESCRIPTION, enum: FILTER_MODES })
  @IsOptional()
  @IsIn(FILTER_MODES)
  levelMode?: FilterMode;

  @ApiPropertyOptional({
    description: 'Matches the quotation number or the lead name, case-insensitively',
    example: 'QT-2026-0001',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
