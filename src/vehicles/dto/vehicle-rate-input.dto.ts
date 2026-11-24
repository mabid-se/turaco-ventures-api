import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { RATE_DATE_FORMAT_MESSAGE } from '../../common/rates/rate-periods.logic.js';
import {
  DATE_ONLY_PATTERN,
  MAX_PRICE,
  OmitOrValidate,
  trimToNull,
} from '../../hotels/dto/hotel-input.helpers.js';

const COST_PRICE_DESCRIPTION =
  'What the transport vendor charges us. Only the super admin may send it; anyone else gets 403.';
const DATE_DESCRIPTION =
  'Pakistan calendar day. Send both dates, or neither for an always-valid rate.';

export class CreateVehicleRateDto {
  @ApiProperty({ example: 22_000, minimum: 1, maximum: MAX_PRICE, description: 'Sell price, PKR' })
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  pricePerDay!: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: MAX_PRICE,
    description: COST_PRICE_DESCRIPTION,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  costPrice?: number | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    example: '2026-06-01',
    description: DATE_DESCRIPTION,
  })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: RATE_DATE_FORMAT_MESSAGE })
  validFrom?: string | null;

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    example: '2026-08-31',
    description: DATE_DESCRIPTION,
  })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: RATE_DATE_FORMAT_MESSAGE })
  validTo?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 60, example: 'Summer peak' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60)
  seasonLabel?: string | null;
}

/** Any subset of the rate fields, at least one. Dates and the label clear with null. */
export class UpdateVehicleRateDto {
  @ApiPropertyOptional({ example: 22_000, minimum: 1, maximum: MAX_PRICE })
  @OmitOrValidate()
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  pricePerDay?: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: MAX_PRICE,
    description: COST_PRICE_DESCRIPTION,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_PRICE)
  costPrice?: number | null;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, example: '2026-06-01' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: RATE_DATE_FORMAT_MESSAGE })
  validFrom?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, example: '2026-08-31' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: RATE_DATE_FORMAT_MESSAGE })
  validTo?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 60, example: 'Summer peak' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(60)
  seasonLabel?: string | null;
}
