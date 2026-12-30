import { ApiProperty, ApiPropertyOptional, type ApiPropertyOptions } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { MAX_PRICE, OmitOrValidate, trimToNull } from '../../hotels/dto/hotel-input.helpers.js';
import {
  MAX_DURATION_DAYS,
  Price,
  RequiredText,
  WholeNumber,
} from '../../trips/dto/trip-input.rules.js';
import { COST_LINE_TYPES, MAX_NAME_LENGTH, type CostLineType } from '../trip-costs.logic.js';

const MAX_COUNT = 1_000;
const MAX_KM = 100_000;
const MAX_LINES = 40;
const MAX_CITIES = 10;
const MAX_COMPANIES = 30;

/** Requires the field on lines of these types; on others it is ignored. */
function ForTypes(...types: CostLineType[]): PropertyDecorator {
  return ValidateIf((line: { type?: CostLineType }) => types.some((type) => type === line.type));
}

export class TripCostLineInputDto {
  @ApiProperty({ enum: COST_LINE_TYPES, enumName: 'TripCostLineType', example: 'per_person_day' })
  @IsEnum(COST_LINE_TYPES)
  type!: CostLineType;

  @ApiProperty({ example: 'Food', minLength: 1, maxLength: 100 })
  @RequiredText(100)
  label!: string;

  @ApiPropertyOptional({
    example: 1_500,
    minimum: 0,
    maximum: MAX_PRICE,
    description: 'Whole PKR; required on every type but `fuel`',
  })
  @ValidateIf((line: { type?: CostLineType }) => line.type !== 'fuel')
  @WholeNumber(0, MAX_PRICE)
  price?: number;

  @ApiPropertyOptional({ example: 560, minimum: 0, maximum: MAX_KM, description: '`fuel` lines' })
  @ForTypes('fuel')
  @WholeNumber(0, MAX_KM)
  km?: number;

  @ApiPropertyOptional({
    example: 2,
    minimum: 0,
    maximum: MAX_DURATION_DAYS,
    description: '`per_person_night` lines',
  })
  @ForTypes('per_person_night')
  @WholeNumber(0, MAX_DURATION_DAYS)
  nights?: number;

  @ApiPropertyOptional({
    example: 5,
    minimum: 0,
    maximum: MAX_COUNT,
    description: '`per_unit` lines',
  })
  @ForTypes('per_unit')
  @WholeNumber(0, MAX_COUNT)
  quantity?: number;

  @ApiPropertyOptional({
    example: false,
    default: false,
    description: 'Per-person lines: count only the paying guests, not the staff',
  })
  @OmitOrValidate()
  @IsBoolean()
  payingGuestsOnly?: boolean;
}

export class TripCostCityInputDto {
  @ApiProperty({ example: 'Lahore', minLength: 1, maxLength: 60 })
  @RequiredText(60)
  city!: string;

  @ApiProperty({ example: 800, minimum: 0, maximum: MAX_KM, description: '0 for the main city' })
  @WholeNumber(0, MAX_KM)
  extraKm!: number;

  @ApiProperty({ example: 8_000, minimum: 0, maximum: MAX_PRICE, description: 'Whole PKR' })
  @WholeNumber(0, MAX_PRICE)
  extraAmount!: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 15_000,
    minimum: 1,
    maximum: MAX_PRICE,
    description: 'A person, whole PKR; empty until the owner types one',
  })
  @IsOptional()
  @Price()
  sellingPrice?: number | null;
}

const LINES_DOC = {
  type: [TripCostLineInputDto] as [typeof TripCostLineInputDto],
  maxItems: MAX_LINES,
  description: 'Every line, in order',
} satisfies ApiPropertyOptions;
const CITIES_DOC = {
  type: [TripCostCityInputDto] as [typeof TripCostCityInputDto],
  maxItems: MAX_CITIES,
  description: 'Every departure city, in order, each once',
} satisfies ApiPropertyOptions;

export class CreateTripCostDto {
  @ApiProperty({ example: 'Summer 2025, coaster', minLength: 1, maxLength: MAX_NAME_LENGTH })
  @RequiredText(MAX_NAME_LENGTH)
  name!: string;

  @ApiProperty({ example: 3, minimum: 1, maximum: MAX_DURATION_DAYS })
  @WholeNumber(1, MAX_DURATION_DAYS)
  days!: number;

  @ApiProperty({ example: 21, minimum: 1, maximum: MAX_COUNT })
  @WholeNumber(1, MAX_COUNT)
  payingGuests!: number;

  @ApiProperty({ example: 3, minimum: 0, maximum: MAX_COUNT })
  @WholeNumber(0, MAX_COUNT)
  staff!: number;

  @ApiProperty({ example: 1, minimum: 1, maximum: MAX_COUNT })
  @WholeNumber(1, MAX_COUNT)
  vehicles!: number;

  @ApiProperty({ example: 5, minimum: 1, maximum: MAX_COUNT })
  @WholeNumber(1, MAX_COUNT)
  kmPerLitre!: number;

  @ApiProperty({ example: 255, minimum: 0, maximum: MAX_PRICE, description: 'A litre, whole PKR' })
  @WholeNumber(0, MAX_PRICE)
  petrolPrice!: number;

  @ApiProperty(LINES_DOC)
  @IsArray()
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => TripCostLineInputDto)
  lines!: TripCostLineInputDto[];

  @ApiProperty(CITIES_DOC)
  @IsArray()
  @ArrayMaxSize(MAX_CITIES)
  @ValidateNested({ each: true })
  @Type(() => TripCostCityInputDto)
  cities!: TripCostCityInputDto[];
}

export class PreviewTripCostDto extends CreateTripCostDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  tripId!: string;
}

/** Any of the fields; a sent list replaces the whole saved list. */
export class UpdateTripCostDto {
  @ApiPropertyOptional({ example: 'Winter 2026', minLength: 1, maxLength: MAX_NAME_LENGTH })
  @OmitOrValidate()
  @RequiredText(MAX_NAME_LENGTH)
  name?: string;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: MAX_DURATION_DAYS })
  @OmitOrValidate()
  @WholeNumber(1, MAX_DURATION_DAYS)
  days?: number;

  @ApiPropertyOptional({ example: 21, minimum: 1, maximum: MAX_COUNT })
  @OmitOrValidate()
  @WholeNumber(1, MAX_COUNT)
  payingGuests?: number;

  @ApiPropertyOptional({ example: 3, minimum: 0, maximum: MAX_COUNT })
  @OmitOrValidate()
  @WholeNumber(0, MAX_COUNT)
  staff?: number;

  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: MAX_COUNT })
  @OmitOrValidate()
  @WholeNumber(1, MAX_COUNT)
  vehicles?: number;

  @ApiPropertyOptional({ example: 5, minimum: 1, maximum: MAX_COUNT })
  @OmitOrValidate()
  @WholeNumber(1, MAX_COUNT)
  kmPerLitre?: number;

  @ApiPropertyOptional({ example: 255, minimum: 0, maximum: MAX_PRICE })
  @OmitOrValidate()
  @WholeNumber(0, MAX_PRICE)
  petrolPrice?: number;

  @ApiPropertyOptional(LINES_DOC)
  @OmitOrValidate()
  @IsArray()
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => TripCostLineInputDto)
  lines?: TripCostLineInputDto[];

  @ApiPropertyOptional(CITIES_DOC)
  @OmitOrValidate()
  @IsArray()
  @ArrayMaxSize(MAX_CITIES)
  @ValidateNested({ each: true })
  @Type(() => TripCostCityInputDto)
  cities?: TripCostCityInputDto[];
}

export class UseTripCostPriceDto {
  @ApiProperty({ format: 'uuid', description: 'A city of this version with a selling price' })
  @IsUUID()
  cityId!: string;
}

export class CompanyPriceInputDto {
  @ApiProperty({ example: 'Blue Sky Tours', minLength: 1, maxLength: 100 })
  @RequiredText(100)
  name!: string;

  @ApiProperty({ example: 14_000, minimum: 1, maximum: MAX_PRICE, description: 'Whole PKR' })
  @Price()
  price!: number;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 60, example: 'Lahore' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60)
  city?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200, example: 'May 2025' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(200)
  note?: string | null;
}

/** The whole list in order; `[]` clears it. */
export class ReplaceCompanyPricesDto {
  @ApiProperty({ type: [CompanyPriceInputDto], maxItems: MAX_COMPANIES })
  @IsArray()
  @ArrayMaxSize(MAX_COMPANIES)
  @ValidateNested({ each: true })
  @Type(() => CompanyPriceInputDto)
  companies!: CompanyPriceInputDto[];
}
