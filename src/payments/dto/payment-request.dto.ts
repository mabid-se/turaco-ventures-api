import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { OmitOrValidate, trimToNull } from '../../hotels/dto/hotel-input.helpers.js';
import {
  PAYMENT_AMOUNT_MAX,
  PAYMENT_AMOUNT_MIN,
  PAYMENT_METHODS,
  PAYMENT_NOTE_MAX,
  REFERENCE_MAX,
  type PaymentMethodValue,
} from '../payments.logic.js';

/** M6-03: record money a customer paid for a trip run. Amounts are whole PKR. */
export class CreatePaymentDto {
  @ApiProperty({ example: 50_000, minimum: PAYMENT_AMOUNT_MIN, maximum: PAYMENT_AMOUNT_MAX })
  @IsInt()
  @Min(PAYMENT_AMOUNT_MIN)
  @Max(PAYMENT_AMOUNT_MAX)
  amount!: number;

  @ApiProperty({ enum: PAYMENT_METHODS, enumName: 'PaymentMethod' })
  @IsIn(PAYMENT_METHODS)
  method!: PaymentMethodValue;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'When the customer paid (UTC); now when left out; not in the future',
    example: '2026-11-01T06:30:00.000Z',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  paidAt?: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: REFERENCE_MAX,
    description: 'Bank transaction id, wallet reference or cheque number',
    example: 'TRX-88213',
  })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(REFERENCE_MAX)
  reference?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: PAYMENT_NOTE_MAX })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(PAYMENT_NOTE_MAX)
  note?: string | null;
}

/**
 * M6-03 Q1 A: correct a payment. Every field optional; send at least one.
 * `reference` and `note` clear with `null`. The receipt number and run never change.
 */
export class UpdatePaymentDto {
  @ApiPropertyOptional({
    example: 50_000,
    minimum: PAYMENT_AMOUNT_MIN,
    maximum: PAYMENT_AMOUNT_MAX,
  })
  @OmitOrValidate()
  @IsInt()
  @Min(PAYMENT_AMOUNT_MIN)
  @Max(PAYMENT_AMOUNT_MAX)
  amount?: number;

  @ApiPropertyOptional({ enum: PAYMENT_METHODS, enumName: 'PaymentMethod' })
  @OmitOrValidate()
  @IsIn(PAYMENT_METHODS)
  method?: PaymentMethodValue;

  @ApiPropertyOptional({ format: 'date-time', example: '2026-11-01T06:30:00.000Z' })
  @OmitOrValidate()
  @IsISO8601({ strict: true })
  paidAt?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: REFERENCE_MAX })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(REFERENCE_MAX)
  reference?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: PAYMENT_NOTE_MAX })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(PAYMENT_NOTE_MAX)
  note?: string | null;
}
