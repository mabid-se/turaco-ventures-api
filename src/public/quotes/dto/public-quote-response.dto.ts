import { ApiProperty } from '@nestjs/swagger';
import { QuotationStatus, QuotationType } from '../../../generated/prisma/client.js';
import {
  QuotationDayDto,
  QuotationInclusionDto,
} from '../../../quotations/dto/quotation-plan.dto.js';

/** One service as the customer sees it: its name only, never a price (M9-10 AC-9). */
export class PublicQuoteItemDto {
  @ApiProperty({ example: 'Hotel One: Deluxe Room' })
  description!: string;
}

export class PublicQuoteDayDto extends QuotationDayDto {
  @ApiProperty({ example: 1, description: '0 is the night before the trip' })
  dayNumber!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2027-07-05',
    description: 'Null without a travel start date',
  })
  date!: string | null;
}

export class PublicQuotePricePerPersonDto {
  @ApiProperty({ type: 'integer', example: 40_000, description: 'Whole PKR, rounded' })
  amount!: number;

  @ApiProperty({ description: 'False when rounded: show it as "about PKR 33,333"' })
  isExact!: boolean;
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

  @ApiProperty({
    example: '5-Day Family Tour to Naran',
    description: '"Quotation QT-2026-0001" when staff wrote no title',
  })
  title!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Islamabad' })
  departureCity!: string | null;

  @ApiProperty({ type: 'integer', nullable: true, example: 10 })
  adults!: number | null;

  @ApiProperty({ type: 'integer', nullable: true, example: 2 })
  children!: number | null;

  @ApiProperty({ description: 'The first day is Day 0, the night before the trip' })
  startsNightBefore!: boolean;

  @ApiProperty({ type: [PublicQuoteDayDto], description: 'Empty on quotations without a plan' })
  days!: PublicQuoteDayDto[];

  @ApiProperty({
    type: [QuotationInclusionDto],
    description: 'The service names stand in when staff wrote no included line',
  })
  inclusions!: QuotationInclusionDto[];

  @ApiProperty({ type: [PublicQuoteItemDto] })
  items!: PublicQuoteItemDto[];

  @ApiProperty({ example: 330_000, description: 'Whole PKR' })
  total!: number;

  @ApiProperty({
    type: PublicQuotePricePerPersonDto,
    nullable: true,
    description: 'Null with children, or when the number of adults is not known',
  })
  pricePerPerson!: PublicQuotePricePerPersonDto | null;

  @ApiProperty({ type: String, nullable: true, example: 'Breakfast included.' })
  notes!: string | null;

  @ApiProperty({ description: 'The fixed words above the plan' })
  welcome!: string;

  @ApiProperty({ description: 'The fixed words at the end; the last line is the name' })
  closing!: string;

  @ApiProperty({ type: [String], description: 'The standard terms, printed in order' })
  terms!: string[];
}
