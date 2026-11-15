import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { VENDOR_TYPES, type VendorTypeValue } from '../vendors.logic.js';

export const DEFAULT_VENDOR_PAGE = 1;
export const DEFAULT_VENDOR_PAGE_SIZE = 20;
export const MAX_VENDOR_PAGE_SIZE = 50;
export const VENDOR_SEARCH_MAX_LENGTH = 100;

/** Query strings carry `true`/`false`; anything else is left for `@IsBoolean` to refuse. */
function toBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return value;
}

export class ListVendorsQueryDto {
  @ApiPropertyOptional({ description: 'Page number, starting at 1', example: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    description: 'Rows per page',
    example: DEFAULT_VENDOR_PAGE_SIZE,
    minimum: 1,
    maximum: MAX_VENDOR_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_VENDOR_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({
    description: 'One vendor type; matches vendors that have it',
    enum: VENDOR_TYPES,
    example: 'guide',
  })
  @IsOptional()
  @IsIn(VENDOR_TYPES)
  type?: VendorTypeValue;

  @ApiPropertyOptional({
    description: 'Any part of the city name, any case',
    example: 'Skardu',
    maxLength: VENDOR_SEARCH_MAX_LENGTH,
  })
  @IsOptional()
  @IsString()
  @MaxLength(VENDOR_SEARCH_MAX_LENGTH)
  city?: string;

  @ApiPropertyOptional({
    description: 'Vendor code (exact), any part of the name, or either phone by its digits',
    example: 'karim',
    maxLength: VENDOR_SEARCH_MAX_LENGTH,
  })
  @IsOptional()
  @IsString()
  @MaxLength(VENDOR_SEARCH_MAX_LENGTH)
  q?: string;

  @ApiPropertyOptional({
    description: '`true` lists only archived vendors; default `false`',
    example: false,
    default: false,
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  archived?: boolean;
}
