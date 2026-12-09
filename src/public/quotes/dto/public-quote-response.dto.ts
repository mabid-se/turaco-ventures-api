import { ApiProperty } from '@nestjs/swagger';
import { QuotationStatus, QuotationType } from '../../../generated/prisma/client.js';

/** One saved line as the customer sees it: no cost, no choices, no ids. */
export class PublicQuoteItemDto {
  @ApiProperty({ example: 'Hotel One: Deluxe Room' })
  description!: string;

  @ApiProperty({ example: 12 })
  quantity!: number;

  @ApiProperty({ example: 8_000, description: 'Whole PKR' })
  unitPrice!: number;

  @ApiProperty({ example: 96_000, description: 'Whole PKR' })
  lineTotal!: number;
}

/** M4-06: the read-only quote behind a share link; the same content as the PDF. */
export class PublicQuoteDto {
  @ApiProperty({ example: 'QT-2026-0001' })
  number!: string;

  @ApiProperty({
    enum: QuotationStatus,
    example: QuotationStatus.sent,
    description: 'A sent quotation past its validity date shows as expired',
  })
  status!: QuotationStatus;

  @ApiProperty({ enum: QuotationType })
  type!: QuotationType;

  @ApiProperty({ example: '2026-12-02', description: 'The Pakistan day it was sent, else today' })
  issuedOn!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-11-17',
    description: 'M4-14: the Pakistan day it was accepted or rejected; null for other statuses',
  })
  decidedOn!: string | null;

  @ApiProperty({ example: 'Ayesha Khan' })
  customerName!: string;

  @ApiProperty({ type: String, nullable: true, example: '2027-07-05' })
  travelStartDate!: string | null;

  @ApiProperty({ example: '2026-12-09' })
  validUntil!: string;

  @ApiProperty({ type: [PublicQuoteItemDto] })
  items!: PublicQuoteItemDto[];

  @ApiProperty({ example: 336_000, description: 'Whole PKR' })
  subtotal!: number;

  @ApiProperty({ example: 6_000, description: 'Whole PKR' })
  discount!: number;

  @ApiProperty({ example: 330_000, description: 'Whole PKR' })
  total!: number;

  @ApiProperty({ type: String, nullable: true, example: 'Breakfast included.' })
  notes!: string | null;

  @ApiProperty({ type: [String], description: 'The standard terms, printed in order' })
  terms!: string[];
}
