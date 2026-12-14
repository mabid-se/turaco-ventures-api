import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { trimToNull } from '../../hotels/dto/hotel-input.helpers.js';
import {
  TRIP_CATEGORIES,
  TRIP_TYPES,
  type TripCategoryValue,
  type TripTypeValue,
} from '../trips.logic.js';
import {
  CategoryList,
  DestinationIdList,
  MAX_DURATION_DAYS,
  MAX_SORT_ORDER,
  Price,
  RequiredText,
  TextList,
  WholeNumber,
} from './trip-input.rules.js';
import {
  RICH_TEXT_LIMITS,
  RichText,
  richTextDoc,
} from '../../common/rich-text/rich-text.decorator.js';

export class CreateTripDto {
  @ApiProperty({ example: 'Naran Kaghan Family Getaway', minLength: 1, maxLength: 120 })
  @RequiredText(120)
  title!: string;

  @ApiPropertyOptional({
    example: 'naran-kaghan-family-getaway',
    maxLength: 80,
    description: 'Made from the title when left out',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  slug?: string;

  @ApiProperty({
    enum: TRIP_CATEGORIES,
    enumName: 'TripCategory',
    isArray: true,
    minItems: 1,
    maxItems: 6,
    example: ['families', 'visitors_from_abroad'],
    description: '`custom` is for leads only and is refused',
  })
  @CategoryList()
  categories!: TripCategoryValue[];

  @ApiProperty({ enum: TRIP_TYPES, enumName: 'TripType', example: 'scheduled' })
  @IsEnum(TRIP_TYPES)
  type!: TripTypeValue;

  @ApiProperty({ example: 4, minimum: 1, maximum: MAX_DURATION_DAYS })
  @WholeNumber(1, MAX_DURATION_DAYS)
  durationDays!: number;

  @ApiProperty({
    type: [String],
    minItems: 1,
    maxItems: 5,
    example: ['Lahore', 'Islamabad'],
    description: 'Pickup cities in order; the first is the main one; each city once',
  })
  @TextList(1, 5, 60)
  departureCities!: string[];

  @ApiProperty({
    example: '<p>Four days by the lakes of Naran.</p>',
    minLength: 1,
    ...richTextDoc(RICH_TEXT_LIMITS.description.textMax, RICH_TEXT_LIMITS.description.htmlMax),
  })
  @RichText({ label: 'Description', ...RICH_TEXT_LIMITS.description, required: true })
  description!: string;

  @ApiProperty({ example: 45_000, minimum: 1, description: 'Default sell price, whole PKR' })
  @Price()
  basePrice!: number;

  @ApiProperty({
    type: [String],
    format: 'uuid',
    minItems: 1,
    maxItems: 10,
    description: 'Active destinations (unpublished allowed)',
  })
  @DestinationIdList()
  destinationIds!: string[];

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80, example: 'Every Thursday' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(80)
  scheduleLabel?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 40, example: 'May to Sep' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(40)
  bestSeason?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: 120,
    example: 'Custom groups of 10 or more',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(120)
  cardNote?: string | null;

  @ApiPropertyOptional({ type: [String], maxItems: 10, example: ['Saif-ul-Malook', 'Babusar'] })
  @IsOptional()
  @TextList(0, 10, 80)
  highlights?: string[];

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional({ example: false, default: false, description: 'Show the price publicly' })
  @IsOptional()
  @IsBoolean()
  isPricePublic?: boolean;

  @ApiPropertyOptional({ example: 0, minimum: 0, maximum: MAX_SORT_ORDER, default: 0 })
  @IsOptional()
  @WholeNumber(0, MAX_SORT_ORDER)
  sortOrder?: number;
}
