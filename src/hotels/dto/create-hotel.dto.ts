import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
import { trimEach, trimText } from './hotel-input.helpers.js';

export class CreateHotelDto {
  @ApiProperty({ example: 'Serena Gilgit', minLength: 1, maxLength: 120 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'Jutial, Gilgit', minLength: 1, maxLength: 300 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  address!: string;

  @ApiProperty({ format: 'uuid', description: 'An active destination (published or not)' })
  @IsUUID()
  destinationId!: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'An active vendor with the hotel type',
  })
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
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @Transform(trimEach)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(60, { each: true })
  amenities?: string[];

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ example: false, default: false, description: 'Show the "From" price' })
  @IsOptional()
  @IsBoolean()
  isPricePublic?: boolean;
}
