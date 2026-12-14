import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DestinationRegion, SeasonMonthState } from '../../generated/prisma/client.js';
import {
  RICH_TEXT_LIMITS,
  RichText,
  richTextDoc,
} from '../../common/rich-text/rich-text.decorator.js';

export function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export function preserveNullAndNumber({ value }: { value: unknown }): unknown {
  if (value === null || value === undefined || value === '') return value;
  return Number(value);
}

export class CreateDestinationDto {
  @ApiProperty({ example: 'Hunza Valley', maxLength: 100 })
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: 'hunza-valley', maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  slug?: string;

  @ApiProperty({ enum: DestinationRegion, example: DestinationRegion.gilgit_baltistan })
  @IsEnum(DestinationRegion)
  region!: DestinationRegion;

  @ApiProperty({ example: 'Apricot orchards, Rakaposhi views and Attabad Lake.', maxLength: 300 })
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  summary!: string;

  @ApiProperty({
    example: '<p>Long destination page description.</p>',
    ...richTextDoc(RICH_TEXT_LIMITS.description.textMax, RICH_TEXT_LIMITS.description.htmlMax),
  })
  @RichText({ label: 'Description', ...RICH_TEXT_LIMITS.description, required: false })
  description!: string;

  @ApiPropertyOptional({ enum: SeasonMonthState, isArray: true, minItems: 12, maxItems: 12 })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(12)
  @ArrayMaxSize(12)
  @IsEnum(SeasonMonthState, { each: true })
  seasonMonths?: SeasonMonthState[];

  @ApiPropertyOptional({ type: [String], maxItems: 20, example: ['Carry cash in smaller towns.'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((item) => (typeof item === 'string' ? item.trim() : item))
      : value,
  )
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  travelTips?: string[];

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: -90,
    maximum: 90,
    example: 36.3167,
  })
  @IsOptional()
  @Transform(preserveNullAndNumber)
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: -180,
    maximum: 180,
    example: 74.65,
  })
  @IsOptional()
  @Transform(preserveNullAndNumber)
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 9999, example: 0, default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;
}
