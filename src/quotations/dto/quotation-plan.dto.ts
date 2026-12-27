import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { TripInclusionKind, TripMeal } from '../../generated/prisma/client.js';
import { OmitOrValidate, trimText, trimToNull } from '../../hotels/dto/hotel-input.helpers.js';
import { MAX_COUNT } from './quotation-item-input.dto.js';

/** M9-10 limits (spec, API contract). A trip has up to 30 days plus Day 0. */
const MAX_DAYS = 31;
const MAX_INCLUSIONS = 40;
const TITLE_MAX = 120;
const DETAILS_MAX = 8_000;
const SHORT_TEXT_MAX = 80;

const DAY_ZERO = 'The first day is Day 0, the night before the trip';

export class QuotationDayInputDto {
  @ApiProperty({ example: 'Islamabad to Shogran', minLength: 1, maxLength: TITLE_MAX })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(TITLE_MAX)
  title!: string;

  @ApiPropertyOptional({
    example: 'Drive through Balakot.\n- Tea stop',
    maxLength: DETAILS_MAX,
    description: 'Plain text; a line starting with "- " prints as a bullet',
  })
  @OmitOrValidate()
  @Transform(trimText)
  @IsString()
  @MaxLength(DETAILS_MAX)
  details?: string;

  @ApiPropertyOptional({ enum: TripMeal, enumName: 'TripMeal', isArray: true })
  @OmitOrValidate()
  @IsArray()
  @ArrayUnique()
  @IsEnum(TripMeal, { each: true })
  meals?: TripMeal[];

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: SHORT_TEXT_MAX,
    example: 'Naran',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(SHORT_TEXT_MAX)
  overnightPlace?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: SHORT_TEXT_MAX,
    example: 'About 7 hours',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(SHORT_TEXT_MAX)
  travelTime?: string | null;
}

/** An included or not included line, sent and returned in this shape. */
export class QuotationInclusionDto {
  @ApiProperty({ enum: TripInclusionKind, enumName: 'TripInclusionKind', example: 'included' })
  @IsEnum(TripInclusionKind)
  kind!: TripInclusionKind;

  @ApiProperty({ example: 'Private Coaster with driver', minLength: 1, maxLength: 200 })
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  text!: string;
}

/**
 * The plan fields create and change share, all optional. On a change a field
 * left out stays as it is; `null` or an empty list clears it.
 */
export class QuotationPlanInputDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: TITLE_MAX,
    example: '5-Day Family Tour to Shogran and Naran',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(TITLE_MAX)
  title?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: SHORT_TEXT_MAX,
    example: 'Islamabad',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(SHORT_TEXT_MAX)
  departureCity?: string | null;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: MAX_COUNT,
    example: 10,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_COUNT)
  adults?: number | null;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 0,
    maximum: MAX_COUNT,
    example: 2,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_COUNT)
  children?: number | null;

  @ApiPropertyOptional({ description: DAY_ZERO })
  @OmitOrValidate()
  @IsBoolean({ message: 'startsNightBefore must be true or false' })
  startsNightBefore?: boolean;

  @ApiPropertyOptional({ type: [QuotationDayInputDto], maxItems: MAX_DAYS })
  @OmitOrValidate()
  @IsArray()
  @ArrayMaxSize(MAX_DAYS)
  @ValidateNested({ each: true })
  @Type(() => QuotationDayInputDto)
  days?: QuotationDayInputDto[];

  @ApiPropertyOptional({ type: [QuotationInclusionDto], maxItems: MAX_INCLUSIONS })
  @OmitOrValidate()
  @IsArray()
  @ArrayMaxSize(MAX_INCLUSIONS)
  @ValidateNested({ each: true })
  @Type(() => QuotationInclusionDto)
  inclusions?: QuotationInclusionDto[];
}

/** A saved day, in the shape the builder sends back. */
export class QuotationDayDto {
  @ApiProperty({ example: 'Islamabad to Shogran' })
  title!: string;

  @ApiProperty({
    example: 'Drive through Balakot.\n- Tea stop',
    description: 'Plain text; a line starting with "- " is a bullet',
  })
  details!: string;

  @ApiProperty({ enum: TripMeal, enumName: 'TripMeal', isArray: true })
  meals!: TripMeal[];

  @ApiProperty({ type: String, nullable: true, example: 'Shogran' })
  overnightPlace!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'About 7 hours' })
  travelTime!: string | null;
}

/** AC-2: a trip as a plan, ready to edit and send with a quotation. */
export class TripQuotationPlanDto {
  @ApiProperty({ example: 'Shogran and Naran' })
  title!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Islamabad' })
  departureCity!: string | null;

  @ApiProperty({ description: DAY_ZERO })
  startsNightBefore!: boolean;

  @ApiProperty({ type: [QuotationDayDto] })
  days!: QuotationDayDto[];

  @ApiProperty({ type: [QuotationInclusionDto] })
  inclusions!: QuotationInclusionDto[];
}
