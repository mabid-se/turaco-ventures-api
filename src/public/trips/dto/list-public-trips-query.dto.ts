import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { TripCategory, TripType } from '../../../generated/prisma/client.js';

/** Defaults and caps live here so the controller, service and tests agree. */
export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

export const TRIP_SORT_VALUES = ['next_departure'] as const;

export type TripSortValue = (typeof TRIP_SORT_VALUES)[number];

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

export class ListPublicTripsQueryDto {
  @ApiPropertyOptional({
    description: 'Only trips that include this category',
    enum: TripCategory,
    example: TripCategory.families,
  })
  @IsOptional()
  @IsEnum(TripCategory)
  category?: TripCategory;

  @ApiPropertyOptional({
    description: 'Only trips of this type',
    enum: TripType,
    example: TripType.scheduled,
  })
  @IsOptional()
  @IsEnum(TripType)
  type?: TripType;

  @ApiPropertyOptional({
    description: 'Sort order for the list',
    enum: TRIP_SORT_VALUES,
    example: 'next_departure',
  })
  @IsOptional()
  @IsIn(TRIP_SORT_VALUES)
  sort?: TripSortValue;

  @ApiPropertyOptional({
    description: 'Only trips linked to this destination slug',
    example: 'hunza-valley',
  })
  @IsOptional()
  @IsString()
  destinationSlug?: string;

  @ApiPropertyOptional({
    description: 'Only featured trips (landing page)',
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
