import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { OmitOrValidate, trimToNull } from '../../hotels/dto/hotel-input.helpers.js';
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

/**
 * Any subset of the trip fields, at least one. Only `scheduleLabel`,
 * `bestSeason` and `cardNote` clear with null; `highlights` clears with [].
 * `destinationIds` replaces the whole set of linked destinations.
 */
export class UpdateTripDto {
  @ApiPropertyOptional({ example: 'Naran Kaghan Family Getaway', minLength: 1, maxLength: 120 })
  @OmitOrValidate()
  @RequiredText(120)
  title?: string;

  @ApiPropertyOptional({ example: 'naran-kaghan-family-getaway', maxLength: 80 })
  @OmitOrValidate()
  @IsString()
  @MaxLength(80)
  slug?: string;

  @ApiPropertyOptional({
    enum: TRIP_CATEGORIES,
    enumName: 'TripCategory',
    isArray: true,
    minItems: 1,
    maxItems: 6,
  })
  @OmitOrValidate()
  @CategoryList()
  categories?: TripCategoryValue[];

  @ApiPropertyOptional({ enum: TRIP_TYPES, enumName: 'TripType', example: 'flexible' })
  @OmitOrValidate()
  @IsEnum(TRIP_TYPES)
  type?: TripTypeValue;

  @ApiPropertyOptional({ example: 4, minimum: 1, maximum: MAX_DURATION_DAYS })
  @OmitOrValidate()
  @WholeNumber(1, MAX_DURATION_DAYS)
  durationDays?: number;

  @ApiPropertyOptional({ type: [String], minItems: 1, maxItems: 5, example: ['Lahore'] })
  @OmitOrValidate()
  @TextList(1, 5, 60)
  departureCities?: string[];

  @ApiPropertyOptional({
    example: '<p>Four days by the lakes.</p>',
    minLength: 1,
    ...richTextDoc(RICH_TEXT_LIMITS.description.textMax, RICH_TEXT_LIMITS.description.htmlMax),
  })
  @OmitOrValidate()
  @RichText({ label: 'Description', ...RICH_TEXT_LIMITS.description, required: true })
  description?: string;

  @ApiPropertyOptional({ example: 45_000, minimum: 1 })
  @OmitOrValidate()
  @Price()
  basePrice?: number;

  @ApiPropertyOptional({ type: [String], format: 'uuid', minItems: 1, maxItems: 10 })
  @OmitOrValidate()
  @DestinationIdList()
  destinationIds?: string[];

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80 })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(80)
  scheduleLabel?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 40 })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(40)
  bestSeason?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 120 })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(120)
  cardNote?: string | null;

  @ApiPropertyOptional({ type: [String], maxItems: 10, description: '[] clears the list' })
  @OmitOrValidate()
  @TextList(0, 10, 80)
  highlights?: string[];

  @ApiPropertyOptional({ example: true })
  @OmitOrValidate()
  @IsBoolean()
  isPublished?: boolean;

  @ApiPropertyOptional({ example: true })
  @OmitOrValidate()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional({ example: true })
  @OmitOrValidate()
  @IsBoolean()
  isPricePublic?: boolean;

  @ApiPropertyOptional({ example: 0, minimum: 0, maximum: MAX_SORT_ORDER })
  @OmitOrValidate()
  @WholeNumber(0, MAX_SORT_ORDER)
  sortOrder?: number;
}
