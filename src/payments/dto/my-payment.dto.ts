import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { PAYMENT_METHODS, type PaymentMethodValue } from '../payments.logic.js';

/** M5-03: one of the customer's payments. Never the staff note or who recorded it. */
export class MyPaymentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'RC-2026-0047' })
  receiptNumber!: string;

  @ApiProperty({ example: 31_500, description: 'Whole PKR' })
  amount!: number;

  @ApiProperty({ enum: PAYMENT_METHODS, enumName: 'PaymentMethod' })
  method!: PaymentMethodValue;

  @ApiProperty({ format: 'date-time' })
  paidAt!: string;

  @ApiProperty({ type: String, nullable: true, example: 'JC-552190' })
  reference!: string | null;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Opens in My quotes; null when the run has no quotation of hers',
  })
  quotationId!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'QT-2026-0019' })
  quotationNumber!: string | null;

  @ApiProperty({ example: 'Skardu & Shangrila', description: 'The trip run title' })
  tripTitle!: string;
}

export class MyPaymentListDto {
  @ApiProperty({ type: [MyPaymentDto], description: 'Newest paid first' })
  data!: MyPaymentDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
