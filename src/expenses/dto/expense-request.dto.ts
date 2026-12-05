import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import {
  DATE_ONLY_PATTERN,
  OmitOrValidate,
  trimToNull,
} from '../../hotels/dto/hotel-input.helpers.js';
import {
  MAX_UPLOAD_BYTES,
  UPLOAD_CONTENT_TYPES,
  type UploadContentType,
} from '../../uploads/uploads.logic.js';
import {
  AMOUNT_MAX,
  AMOUNT_MIN,
  EXPENSE_PAYMENT_METHODS,
  NOTE_MAX,
  type ExpensePaymentMethodValue,
} from '../expenses.logic.js';

const DATE_MESSAGE = 'must be a date like 2026-05-12';

/** M6-02: add an expense to a trip run. Amounts are whole PKR. */
export class CreateExpenseDto {
  @ApiProperty({ example: 4500, minimum: AMOUNT_MIN, maximum: AMOUNT_MAX })
  @IsInt()
  @Min(AMOUNT_MIN)
  @Max(AMOUNT_MAX)
  amount!: number;

  @ApiProperty({ format: 'uuid', description: 'An active expense category' })
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ enum: EXPENSE_PAYMENT_METHODS, enumName: 'ExpensePaymentMethod' })
  @IsIn(EXPENSE_PAYMENT_METHODS)
  paymentMethod!: ExpensePaymentMethodValue;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'When the money was spent (UTC); now when left out; not in the future',
    example: '2026-11-01T06:30:00.000Z',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  spentAt?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: NOTE_MAX, example: 'Diesel' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(NOTE_MAX)
  note?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'The fileUrl from POST /admin/expenses/receipt-upload',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  receiptUrl?: string | null;
}

/** M6-02: every field optional; send at least one. `note` and `receiptUrl` clear with `null`. */
export class UpdateExpenseDto {
  @ApiPropertyOptional({ example: 4500, minimum: AMOUNT_MIN, maximum: AMOUNT_MAX })
  @OmitOrValidate()
  @IsInt()
  @Min(AMOUNT_MIN)
  @Max(AMOUNT_MAX)
  amount?: number;

  @ApiPropertyOptional({ format: 'uuid', description: 'An active expense category' })
  @OmitOrValidate()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ enum: EXPENSE_PAYMENT_METHODS, enumName: 'ExpensePaymentMethod' })
  @OmitOrValidate()
  @IsIn(EXPENSE_PAYMENT_METHODS)
  paymentMethod?: ExpensePaymentMethodValue;

  @ApiPropertyOptional({ format: 'date-time', example: '2026-11-01T06:30:00.000Z' })
  @OmitOrValidate()
  @IsISO8601({ strict: true })
  spentAt?: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: NOTE_MAX })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MaxLength(NOTE_MAX)
  note?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  receiptUrl?: string | null;
}

export class ListExpensesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ enum: EXPENSE_PAYMENT_METHODS, enumName: 'ExpensePaymentMethod' })
  @IsOptional()
  @IsIn(EXPENSE_PAYMENT_METHODS)
  paymentMethod?: ExpensePaymentMethodValue;

  @ApiPropertyOptional({ example: '2026-10-28', description: 'Spent on or after (Pakistan day)' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-01', description: 'Spent on or before (Pakistan day)' })
  @IsOptional()
  @Matches(DATE_ONLY_PATTERN, { message: DATE_MESSAGE })
  to?: string;
}

/** M6-02 Q4: the receipt photo about to be uploaded (same limits as M3-07). */
export class PresignReceiptDto {
  @ApiProperty({ enum: UPLOAD_CONTENT_TYPES, example: 'image/jpeg' })
  @IsIn(UPLOAD_CONTENT_TYPES)
  contentType!: UploadContentType;

  @ApiProperty({ minimum: 1, maximum: MAX_UPLOAD_BYTES, example: 812000 })
  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_BYTES)
  sizeBytes!: number;
}
