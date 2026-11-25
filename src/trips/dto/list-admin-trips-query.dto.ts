import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { parseBoolean } from '../../hotels/dto/hotel-input.helpers.js';
import {
  TRIP_CATEGORIES,
  TRIP_TYPES,
  type TripCategoryValue,
  type TripTypeValue,
} from '../trips.logic.js';

export const DEFAULT_TRIP_PAGE = 1;
export const DEFAULT_TRIP_PAGE_SIZE = 20;
export const MAX_TRIP_PAGE_SIZE = 50;

export class ListAdminTripsQueryDto {
  @ApiPropertyOptional({ minimum: 1, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_TRIP_PAGE_SIZE, example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_TRIP_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({
    maxLength: 100,
    example: 'naran',
    description: 'Any part of the title or slug',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: TRIP_CATEGORIES, enumName: 'TripCategory', example: 'families' })
  @IsOptional()
  @IsEnum(TRIP_CATEGORIES)
  category?: TripCategoryValue;

  @ApiPropertyOptional({ enum: TRIP_TYPES, enumName: 'TripType', example: 'scheduled' })
  @IsOptional()
  @IsEnum(TRIP_TYPES)
  type?: TripTypeValue;

  @ApiPropertyOptional({ format: 'uuid', description: 'Trips linked to this destination' })
  @IsOptional()
  @IsUUID()
  destinationId?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  published?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ description: 'true lists only archived trips', example: false })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  archived?: boolean;
}
