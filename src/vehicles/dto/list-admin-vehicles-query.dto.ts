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

  @ApiPropertyOptional({ enum: VEHICLE_TYPES, enumName: 'VehicleType', example: 'van' })
  @IsOptional()
  @IsEnum(VEHICLE_TYPES)
  type?: VehicleTypeValue;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  vendorId?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  published?: boolean;

  @ApiPropertyOptional({ description: 'true lists only archived vehicles', example: false })
  @IsOptional()
  @Transform(parseBoolean)
  @IsBoolean()
  archived?: boolean;
}
