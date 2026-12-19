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
  UuidsParam,
  ValuesParam,
} from '../../common/listing/list-filter.decorators.js';
import { PRICE_STATUSES, type PriceStatus } from '../../common/listing/list-filter.logic.js';
import type { FilterMode } from '../../leads/lead-list.logic.js';
import { parseBoolean } from './hotel-input.helpers.js';

export const DEFAULT_HOTEL_PAGE = 1;
export const DEFAULT_HOTEL_PAGE_SIZE = 20;
export const MAX_HOTEL_PAGE_SIZE = 50;

export class ListAdminHotelsQueryDto {
  @ApiPropertyOptional({ minimum: 1, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_HOTEL_PAGE_SIZE, example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_HOTEL_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({ maxLength: 100, example: 'serena', description: 'Any part of the name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @UuidsParam('One or more destination ids; any of them matches')
  destinationId?: string[];

  @ModeParam()
  destinationIdMode?: FilterMode;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @ValuesParam({
    values: PRICE_STATUSES,
    description:
      'Published, draft, price shown or price hidden. Values of one kind match any; different kinds must all match',
    example: ['published', 'price_hidden'],
  })
  status?: PriceStatus[];

  @ModeParam()
  statusMode?: FilterMode;

  @CreatedByParam()
  createdBy?: string[];

  @ModeParam()
  createdByMode?: FilterMode;

  @ApiPropertyOptional({ description: 'true lists only archived hotels', example: false })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  archived?: boolean;
}
