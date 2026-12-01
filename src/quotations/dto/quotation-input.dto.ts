import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { QuotationLevel, QuotationType } from '../../generated/prisma/client.js';
import {
  DATE_ONLY_PATTERN,
  OmitOrValidate,
  trimToNull,
} from '../../hotels/dto/hotel-input.helpers.js';
import { MAX_QUOTATION_PRICE, QuotationItemInputDto } from './quotation-item-input.dto.js';

const DATE_MESSAGE = 'must be a date like 2026-05-12';
const MAX_ITEMS = 50;
const NOTES_MAX_LENGTH = 2000;

const ITEMS_DESCRIPTION = 'The lines, 1 to 50, in the order they are shown';

/**
 * The fields create, preview and change share. Create and preview need all the
 * required ones; a change may send any of them (and never `leadId`).
 */
export class CreateQuotationDto {
  @ApiProperty({ format: 'uuid', description: 'The lead this quotation is for' })
  @IsUUID()
  leadId!: string;

  @ApiProperty({ enum: QuotationType, example: QuotationType.trip })
  @IsEnum(QuotationType)
  type!: QuotationType;

  @ApiProperty({ enum: QuotationLevel, example: QuotationLevel.quick })
  @IsEnum(QuotationLevel)
  level!: QuotationLevel;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2026-07-05',
    description: 'Rates are looked up on this day; without it, on today (Pakistan)',
  })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  travelStartDate?: string | null;

  @ApiPropertyOptional({
    example: '2026-12-08',
    description: 'Today or later; empty means 7 days after the creation day',
  })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  validUntil?: string;

  @ApiProperty({ example: 6_000, minimum: 0, maximum: MAX_QUOTATION_PRICE })
  @IsInt()
  @Min(0)
  @Max(MAX_QUOTATION_PRICE)
  discount!: number;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: NOTES_MAX_LENGTH })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(NOTES_MAX_LENGTH)
  notes?: string | null;

  @ApiProperty({ type: [QuotationItemInputDto], description: ITEMS_DESCRIPTION })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => QuotationItemInputDto)
  items!: QuotationItemInputDto[];
}

/** A change to a draft: any field but `leadId`; sent items replace every line. */
export class UpdateQuotationDto {
  @ApiPropertyOptional({ enum: QuotationType })
  @OmitOrValidate()
  @IsEnum(QuotationType)
  type?: QuotationType;

  @ApiPropertyOptional({ enum: QuotationLevel })
  @OmitOrValidate()
  @IsEnum(QuotationLevel)
  level?: QuotationLevel;

  @ApiPropertyOptional({ type: String, nullable: true, example: '2026-07-05' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  travelStartDate?: string | null;

  @ApiPropertyOptional({ example: '2026-12-15', description: 'Today or later' })
  @OmitOrValidate()
  @Matches(DATE_ONLY_PATTERN, { message: DATE_MESSAGE })
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  validUntil?: string;

  @ApiPropertyOptional({ example: 6_000, minimum: 0, maximum: MAX_QUOTATION_PRICE })
  @OmitOrValidate()
  @IsInt()
  @Min(0)
  @Max(MAX_QUOTATION_PRICE)
  discount?: number;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: NOTES_MAX_LENGTH })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(NOTES_MAX_LENGTH)
  notes?: string | null;

  @ApiPropertyOptional({ type: [QuotationItemInputDto], description: ITEMS_DESCRIPTION })
  @OmitOrValidate()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => QuotationItemInputDto)
  items?: QuotationItemInputDto[];
}
