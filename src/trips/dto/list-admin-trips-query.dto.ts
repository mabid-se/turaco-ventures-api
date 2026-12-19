import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CreatedByParam,
  ModeParam,
  ValuesParam,
} from '../../common/listing/list-filter.decorators.js';
import { FEATURED_STATUSES, type FeaturedStatus } from '../../common/listing/list-filter.logic.js';
import { parseBoolean } from '../../hotels/dto/hotel-input.helpers.js';
import type { FilterMode } from '../../leads/lead-list.logic.js';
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

  @ValuesParam({
    values: TRIP_CATEGORIES,
    enumName: 'TripCategory',
    description: 'One or more categories; a trip matches when it has any of them',
    example: ['students', 'families'],
  })
  category?: TripCategoryValue[];

  @ModeParam()
  categoryMode?: FilterMode;

  @ValuesParam({
    values: TRIP_TYPES,
    enumName: 'TripType',
    description: 'One or more trip types; any of them matches',
    example: ['scheduled'],
  })
  type?: TripTypeValue[];

  @ModeParam()
  typeMode?: FilterMode;

  @ApiPropertyOptional({ format: 'uuid', description: 'Trips linked to this destination' })
  @IsOptional()
  @IsUUID()
  destinationId?: string;

  @ValuesParam({
    values: FEATURED_STATUSES,
    description:
      'Published, draft or featured. Values of one kind match any; different kinds must all match',
    example: ['draft', 'featured'],
  })
  status?: FeaturedStatus[];

  @ModeParam()
  statusMode?: FilterMode;

  @CreatedByParam()
  createdBy?: string[];

  @ModeParam()
  createdByMode?: FilterMode;

  @ApiPropertyOptional({ description: 'true lists only archived trips', example: false })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  archived?: boolean;
}
