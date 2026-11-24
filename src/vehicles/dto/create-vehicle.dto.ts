import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
import { trimEach, trimText } from '../../hotels/dto/hotel-input.helpers.js';
import { VEHICLE_TYPES, type VehicleTypeValue } from '../vehicles.logic.js';

export const MAX_CAPACITY = 60;

export class CreateVehicleDto {
  @ApiProperty({ example: 'Toyota Prado', minLength: 1, maxLength: 120 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: VEHICLE_TYPES, enumName: 'VehicleType', example: 'jeep' })
  @IsEnum(VEHICLE_TYPES)
  type!: VehicleTypeValue;

  @ApiProperty({ example: 6, minimum: 1, maximum: MAX_CAPACITY, description: 'Passenger seats' })
  @IsInt()
  @Min(1)
  @Max(MAX_CAPACITY)
  capacity!: number;

  @ApiProperty({ example: 'Four by four for the northern areas', minLength: 1, maxLength: 1000 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  description!: string;

  @ApiPropertyOptional({ type: [String], maxItems: 20, example: ['AC', 'Roof rack'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @Transform(trimEach)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(60, { each: true })
  features?: string[];

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'An active vendor with the transport type',
  })
  @IsOptional()
  @IsUUID()
  vendorId?: string | null;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ example: false, default: false, description: 'Show the "From" price' })
  @IsOptional()
  @IsBoolean()
  isPricePublic?: boolean;
}
