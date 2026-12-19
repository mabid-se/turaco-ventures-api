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
import { PRICE_STATUSES, type PriceStatus } from '../../common/listing/list-filter.logic.js';
import { parseBoolean } from '../../hotels/dto/hotel-input.helpers.js';
import type { FilterMode } from '../../leads/lead-list.logic.js';
import { VEHICLE_TYPES, type VehicleTypeValue } from '../vehicles.logic.js';

export const DEFAULT_VEHICLE_PAGE = 1;
export const DEFAULT_VEHICLE_PAGE_SIZE = 20;
export const MAX_VEHICLE_PAGE_SIZE = 50;

export class ListAdminVehiclesQueryDto {
  @ApiPropertyOptional({ minimum: 1, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_VEHICLE_PAGE_SIZE, example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_VEHICLE_PAGE_SIZE)
  pageSize?: number;

  @ApiPropertyOptional({ maxLength: 100, example: 'prado', description: 'Any part of the name' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ValuesParam({
    values: VEHICLE_TYPES,
    enumName: 'VehicleType',
    description: 'One or more vehicle types; any of them matches',
    example: ['car', 'van'],
  })
  type?: VehicleTypeValue[];

  @ModeParam()
  typeMode?: FilterMode;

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

  @ApiPropertyOptional({ description: 'true lists only archived vehicles', example: false })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  archived?: boolean;
}
