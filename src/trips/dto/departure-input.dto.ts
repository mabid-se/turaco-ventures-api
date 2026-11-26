import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, Matches } from 'class-validator';
import { RATE_DATE_FORMAT_MESSAGE } from '../../common/rates/rate-periods.logic.js';
import {
  DATE_ONLY_PATTERN,
  MAX_PRICE,
  OmitOrValidate,
} from '../../hotels/dto/hotel-input.helpers.js';
import { DEPARTURE_STATUSES, type DepartureStatusValue } from '../trip-content.logic.js';
import { Price, WholeNumber } from './trip-input.rules.js';

export const MAX_SEATS = 500;
const DATE_DESCRIPTION = 'Pakistan calendar day, today or later';
const SEATS_TAKEN_DESCRIPTION = 'Entered by staff; never more than seatsTotal';
const PRICE_DESCRIPTION = 'Whole PKR instead of the trip base price; null uses the base price';

export class CreateDepartureDto {
  @ApiProperty({
    type: String,
    format: 'date',
    example: '2027-04-10',
    description: DATE_DESCRIPTION,
  })
  @Matches(DATE_ONLY_PATTERN, { message: RATE_DATE_FORMAT_MESSAGE })
  startDate!: string;

  @ApiProperty({ example: 25, minimum: 1, maximum: MAX_SEATS })
  @WholeNumber(1, MAX_SEATS)
  seatsTotal!: number;

  @ApiPropertyOptional({
    example: 0,
    minimum: 0,
    maximum: MAX_SEATS,
    description: SEATS_TAKEN_DESCRIPTION,
  })
  @IsOptional()
  @WholeNumber(0, MAX_SEATS)
  seatsTaken?: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: MAX_PRICE,
    description: PRICE_DESCRIPTION,
  })
  @IsOptional()
  @Price()
  priceOverride?: number | null;
}

/** Any subset, at least one. Only `priceOverride` clears with null. */
export class UpdateDepartureDto {
  @ApiPropertyOptional({
    type: String,
    format: 'date',
    example: '2027-04-10',
    description: DATE_DESCRIPTION,
  })
  @OmitOrValidate()
  @Matches(DATE_ONLY_PATTERN, { message: RATE_DATE_FORMAT_MESSAGE })
  startDate?: string;

  @ApiPropertyOptional({ example: 25, minimum: 1, maximum: MAX_SEATS })
  @OmitOrValidate()
  @WholeNumber(1, MAX_SEATS)
  seatsTotal?: number;

  @ApiPropertyOptional({
    example: 6,
    minimum: 0,
    maximum: MAX_SEATS,
    description: SEATS_TAKEN_DESCRIPTION,
  })
  @OmitOrValidate()
  @WholeNumber(0, MAX_SEATS)
  seatsTaken?: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: MAX_PRICE,
    description: PRICE_DESCRIPTION,
  })
  @IsOptional()
  @Price()
  priceOverride?: number | null;

  @ApiPropertyOptional({ enum: DEPARTURE_STATUSES, enumName: 'DepartureStatus' })
  @OmitOrValidate()
  @IsEnum(DEPARTURE_STATUSES)
  status?: DepartureStatusValue;
}
