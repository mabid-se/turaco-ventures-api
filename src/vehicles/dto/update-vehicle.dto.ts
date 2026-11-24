import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { OmitOrValidate, trimEach, trimText } from '../../hotels/dto/hotel-input.helpers.js';
import { VEHICLE_TYPES, type VehicleTypeValue } from '../vehicles.logic.js';
import { MAX_CAPACITY } from './create-vehicle.dto.js';

/** Any subset of the vehicle fields, at least one. Only `vendorId` clears with null. */
export class UpdateVehicleDto {
  @ApiPropertyOptional({ example: 'Toyota Prado', minLength: 1, maxLength: 120 })
  @OmitOrValidate()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ enum: VEHICLE_TYPES, enumName: 'VehicleType', example: 'jeep' })
  @OmitOrValidate()
  @IsEnum(VEHICLE_TYPES)
  type?: VehicleTypeValue;

  @ApiPropertyOptional({ example: 6, minimum: 1, maximum: MAX_CAPACITY })
  @OmitOrValidate()
  @IsInt()
  @Min(1)
  @Max(MAX_CAPACITY)
  capacity?: number;

  @ApiPropertyOptional({ example: 'Four by four', minLength: 1, maxLength: 1000 })
  @OmitOrValidate()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ type: [String], maxItems: 20, example: ['AC', 'Roof rack'] })
  @OmitOrValidate()
  @IsArray()
  @ArrayMaxSize(20)
  @Transform(trimEach)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(60, { each: true })
  features?: string[];

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  vendorId?: string | null;

  @ApiPropertyOptional({ example: true })
  @OmitOrValidate()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ example: true })
  @OmitOrValidate()
  @IsBoolean()
  isPricePublic?: boolean;
}
