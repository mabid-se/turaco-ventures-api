import { ApiProperty } from '@nestjs/swagger';
import { QuotationStatus, QuotationType } from '../../generated/prisma/client.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { PublicQuoteDto } from '../../public/quotes/dto/public-quote-response.dto.js';

/** M5-01: one row of the customer's own quotes. */
export class MyQuoteListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'QT-2026-0001' })
  number!: string;

  @ApiProperty({
    enum: QuotationStatus,
    example: QuotationStatus.sent,
    description: 'Never draft; a sent quotation past its validity date shows as expired',
  })
  status!: QuotationStatus;

  @ApiProperty({ enum: QuotationType })
  type!: QuotationType;

  @ApiProperty({ example: '2026-12-02', description: 'The Pakistan day it was sent' })
  issuedOn!: string;

  @ApiProperty({ type: String, nullable: true, example: '2027-07-05' })
  travelStartDate!: string | null;

  @ApiProperty({ example: '2026-12-09' })
  validUntil!: string;

  @ApiProperty({ example: 330_000, description: 'Whole PKR' })
  total!: number;
}

export class MyQuoteListDto {
  @ApiProperty({ type: [MyQuoteListItemDto], description: 'Newest issued first' })
  data!: MyQuoteListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

/** M5-01: one of the customer's quotes; the share-link content plus its id. */
export class MyQuoteDto extends PublicQuoteDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;
}
