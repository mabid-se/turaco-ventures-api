import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { TripRunRefDto } from '../../trip-runs/dto/trip-run-response.dto.js';
import { PAYMENT_METHODS, type PaymentMethodValue } from '../payments.logic.js';

export class PaymentReceiverDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hina Raza' })
  name!: string;
}

/** M6-03: one payment, in the list and the detail. */
export class PaymentDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'RC-2026-0001', description: 'Never changes and is never reused' })
  receiptNumber!: string;

  @ApiProperty({ type: TripRunRefDto, description: 'The trip run (id, number and title)' })
  tripRun!: TripRunRefDto;

  @ApiProperty({ example: 50_000, description: 'Whole PKR' })
  amount!: number;

  @ApiProperty({ enum: PAYMENT_METHODS, enumName: 'PaymentMethod' })
  method!: PaymentMethodValue;

  @ApiProperty({ format: 'date-time' })
  paidAt!: string;

  @ApiProperty({ type: String, nullable: true, example: 'TRX-88213' })
  reference!: string | null;

  @ApiProperty({ type: String, nullable: true })
  note!: string | null;

  @ApiProperty({ type: PaymentReceiverDto, description: 'The staff member who recorded it' })
  receivedBy!: PaymentReceiverDto;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ format: 'date-time' })
  updatedAt!: string;
}

/** Q3 A: the run's money so far. Whole PKR. */
export class PaymentTotalsDto {
  @ApiProperty({
    type: Number,
    nullable: true,
    example: 120_000,
    description: 'The quotation total; null when the run has no quotation',
  })
  expected!: number | null;

  @ApiProperty({ example: 80_000, description: 'Sum of every payment on the run' })
  received!: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 40_000,
    description: 'expected minus received; negative when overpaid; null without a quotation',
  })
  balanceDue!: number | null;
}

export class PaymentListDto {
  @ApiProperty({ type: [PaymentDto] })
  data!: PaymentDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;

  @ApiProperty({ type: PaymentTotalsDto })
  totals!: PaymentTotalsDto;
}
