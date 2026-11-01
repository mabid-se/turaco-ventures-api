import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DestinationRegion } from '../../../generated/prisma/client.js';

/** Defaults and caps live here so the controller, service and tests agree. */
export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

/**
 * Query params accept `true`/`false` strings; anything else is left untouched so
 * the boolean validator can reject it instead of silently becoming `false`.
 */
function parseBooleanQuery(value: unknown): unknown {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return value;
}

export class ListPublicDestinationsQueryDto {
  @ApiPropertyOptional({
    description: 'Search text matched against the destination name and summary',
    example: 'hunza',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional({
    description: 'Only destinations in this region',
    enum: DestinationRegion,
    example: DestinationRegion.gilgit_baltistan,
  })
  @IsOptional()
  @IsEnum(DestinationRegion)
  region?: DestinationRegion;

  @ApiPropertyOptional({
    description: 'Only featured destinations (landing page)',
    example: true,
  })
  @IsOptional()
  @Transform(({ value }) => parseBooleanQuery(value))
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({
    description: 'Page number, starting at 1',
    example: 1,
    default: DEFAULT_PAGE,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({
    description: 'Rows per page',
    example: DEFAULT_PAGE_SIZE,
    default: DEFAULT_PAGE_SIZE,
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;
}
