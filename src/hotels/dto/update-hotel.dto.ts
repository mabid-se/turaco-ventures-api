import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { OmitOrValidate, trimEach, trimText } from './hotel-input.helpers.js';

/** Any subset of the hotel fields, at least one. Only `vendorId` and `starRating` clear with null. */
export class UpdateHotelDto {
  @ApiPropertyOptional({ example: 'Serena Gilgit', minLength: 1, maxLength: 120 })
  @OmitOrValidate()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({ example: 'Jutial, Gilgit', minLength: 1, maxLength: 300 })
  @OmitOrValidate()
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  address?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @OmitOrValidate()
  @IsUUID()
  destinationId?: string;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  vendorId?: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1, maximum: 5, example: 4 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  starRating?: number | null;

  @ApiPropertyOptional({ type: [String], maxItems: 30, example: ['Wi-Fi', 'Parking'] })
  @OmitOrValidate()
  @IsArray()
  @ArrayMaxSize(30)
  @Transform(trimEach)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(60, { each: true })
  amenities?: string[];

  @ApiPropertyOptional({ example: true })
  @OmitOrValidate()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ example: true })
  @OmitOrValidate()
  @IsBoolean()
  isPricePublic?: boolean;
}
