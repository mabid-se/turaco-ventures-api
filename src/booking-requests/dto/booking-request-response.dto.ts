import { ApiProperty } from '@nestjs/swagger';
import { BookingRequestStatus } from '../../generated/prisma/client.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';

export class BookingItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'hunza-explorer' })
  slug!: string;

  @ApiProperty({ example: 'Hunza Explorer' })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  coverImageUrl!: string | null;
}

export class BookingQuotationRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'QT-2026-0001' })
  number!: string;
}

/** M5-04: a booking request as its customer sees it. */
export class BookingRequestDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: 'BR-2026-0001',
    description: 'Its readable id in addresses; never reused',
  })
  number!: string;

  @ApiProperty({ enum: BookingRequestStatus, example: BookingRequestStatus.pending })
  status!: BookingRequestStatus;

  @ApiProperty({ enum: ['trip', 'hotel', 'vehicle'] })
  kind!: 'trip' | 'hotel' | 'vehicle';

  @ApiProperty({ type: BookingItemDto })
  item!: BookingItemDto;

  @ApiProperty({ example: '2027-05-12' })
  travelStartDate!: string;

  @ApiProperty({ type: String, nullable: true, example: '2027-05-16' })
  travelEndDate!: string | null;

  @ApiProperty({ example: 2 })
  people!: number;

  @ApiProperty({ type: String, nullable: true })
  notes!: string | null;

  @ApiProperty({ type: String, nullable: true, description: "Staff's reason when they cancel" })
  cancelReason!: string | null;

  @ApiProperty({
    type: BookingQuotationRefDto,
    nullable: true,
    description: 'The linked quotation; hidden from the customer while it is a draft',
  })
  quotation!: BookingQuotationRefDto | null;

  @ApiProperty({ example: '2026-12-03T10:05:00.000Z' })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true, example: '2026-12-04T10:05:00.000Z' })
  cancelledAt!: string | null;
}

export class BookingRequestListDto {
  @ApiProperty({ type: [BookingRequestDto], description: 'Newest first' })
  data!: BookingRequestDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
