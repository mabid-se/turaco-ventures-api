import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { QuotationStatus, QuotationType } from '../../generated/prisma/client.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { QuotationDayDto, QuotationInclusionDto } from './quotation-plan.dto.js';
import { QUOTATION_ITEM_KINDS, type QuotationItemKindValue } from './quotation-item-input.dto.js';

const OWNER_ONLY = 'Only for super_admin (decision 30); the key is absent for everyone else';

/** The choices a line was priced from, in the same shape the builder sends. */
export class QuotationLineChoicesDto {
  @ApiProperty({ enum: QUOTATION_ITEM_KINDS })
  kind!: QuotationItemKindValue;

  @ApiPropertyOptional({ format: 'uuid' })
  roomTypeId?: string;

  @ApiPropertyOptional({ example: 3 })
  rooms?: number;

  @ApiPropertyOptional({ example: 4 })
  nights?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  vehicleId?: string;

  @ApiPropertyOptional({ example: 1 })
  vehicles?: number;

  @ApiPropertyOptional({ example: 5 })
  days?: number;

  @ApiPropertyOptional({ format: 'uuid' })
  tripId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  departureId?: string;

  @ApiPropertyOptional({ example: 2 })
  adults?: number;

  @ApiPropertyOptional({ example: 0 })
  children?: number;

  @ApiPropertyOptional({ example: 30_000 })
  childUnitPrice?: number;

  @ApiPropertyOptional({ example: 'Guide' })
  description?: string;

  @ApiPropertyOptional({ example: 1 })
  quantity?: number;

  @ApiPropertyOptional({ example: 10_000, description: 'The staff price, when one was sent' })
  unitPrice?: number;
}

/** A priced line, as preview returns it. */
export class QuotationPricedLineDto {
  @ApiProperty({ enum: QUOTATION_ITEM_KINDS })
  kind!: QuotationItemKindValue;

  @ApiProperty({ example: 'Pine Park Hotel - Deluxe Room' })
  description!: string;

  @ApiProperty({ example: 12, description: 'Rooms x nights, vehicles x days, travellers or count' })
  quantity!: number;

  @ApiProperty({ example: 8_000 })
  unitPrice!: number;

  @ApiProperty({ example: 96_000 })
  lineTotal!: number;

  @ApiPropertyOptional({ type: 'integer', nullable: true, example: 6_000, description: OWNER_ONLY })
  unitCost?: number | null;
}

/** A saved line: the snapshot plus the choices to reopen it. */
export class QuotationItemDto extends QuotationPricedLineDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 0, description: 'Order in the quotation, from 0' })
  position!: number;

  @ApiProperty({
    type: QuotationLineChoicesDto,
    nullable: true,
    description: 'Null on the children line of a split trip; resend only lines that have choices',
  })
  choices!: QuotationLineChoicesDto | null;
}

class QuotationTotalsDto {
  @ApiProperty({ example: 336_000 })
  subtotal!: number;

  @ApiProperty({ example: 6_000 })
  discount!: number;

  @ApiProperty({ example: 330_000 })
  total!: number;

  @ApiPropertyOptional({ type: 'integer', nullable: true, description: OWNER_ONLY })
  costTotal?: number | null;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    description: `total - costTotal. ${OWNER_ONLY}`,
  })
  margin?: number | null;
}

export class QuotationPreviewDto extends QuotationTotalsDto {
  @ApiProperty({ type: [QuotationPricedLineDto] })
  items!: QuotationPricedLineDto[];
}

export class QuotationLeadRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'TV 2612.7' })
  leadNumber!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;
}

export class QuotationLeadDto extends QuotationLeadRefDto {
  @ApiProperty({ example: '+923001112233' })
  phone!: string;
}

export class QuotationPersonDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Sara Khan' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  image!: string | null;
}

export class QuotationDetailDto extends QuotationTotalsDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'QT-2026-0001' })
  number!: string;

  @ApiProperty({
    enum: QuotationStatus,
    example: QuotationStatus.draft,
    description: 'A sent quotation past its validity date shows as expired',
  })
  status!: QuotationStatus;

  @ApiProperty({ enum: QuotationType })
  type!: QuotationType;

  @ApiProperty({ type: QuotationLeadDto })
  lead!: QuotationLeadDto;

  @ApiProperty({ type: QuotationPersonDto })
  createdBy!: QuotationPersonDto;

  @ApiProperty({ type: String, nullable: true, example: '2026-07-05' })
  travelStartDate!: string | null;

  @ApiProperty({ example: '2026-12-08' })
  validUntil!: string;

  @ApiProperty({ type: String, nullable: true })
  notes!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '5-Day Family Tour to Naran' })
  title!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Islamabad' })
  departureCity!: string | null;

  @ApiProperty({ type: 'integer', nullable: true, example: 10 })
  adults!: number | null;

  @ApiProperty({ type: 'integer', nullable: true, example: 2 })
  children!: number | null;

  @ApiProperty({ description: 'The first day is Day 0, the night before the trip' })
  startsNightBefore!: boolean;

  @ApiProperty({ type: [QuotationDayDto], description: 'The plan (M9-10), in order' })
  days!: QuotationDayDto[];

  @ApiProperty({ type: [QuotationInclusionDto], description: 'Exactly the saved lines, in order' })
  inclusions!: QuotationInclusionDto[];

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-12-01T10:00:00.000Z',
    description: 'When it was marked sent',
  })
  sentAt!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: null,
    description: 'When it was marked accepted or rejected',
  })
  decidedAt!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'https://turacoventures.vercel.app/q/3q2Y5x0mWkzv1pQ8rT6uYb9cN4dE7fG2hJ5kL8mN0pQ',
    description: 'The public share link; null until staff create one (M4-06)',
  })
  shareUrl!: string | null;

  @ApiProperty({ type: [QuotationItemDto] })
  items!: QuotationItemDto[];

  @ApiProperty({ example: '2026-12-01T09:30:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-12-01T09:30:00.000Z' })
  updatedAt!: string;
}

export class QuotationListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'QT-2026-0001' })
  number!: string;

  @ApiProperty({ type: QuotationLeadRefDto })
  lead!: QuotationLeadRefDto;

  @ApiProperty({ enum: QuotationType })
  type!: QuotationType;

  @ApiProperty({ enum: QuotationStatus })
  status!: QuotationStatus;

  @ApiProperty({ example: 330_000 })
  total!: number;

  @ApiProperty({ example: '2026-12-08' })
  validUntil!: string;

  @ApiProperty({ example: '2026-12-01T09:30:00.000Z' })
  createdAt!: string;
}

export class QuotationListResponseDto {
  @ApiProperty({ type: [QuotationListItemDto] })
  data!: QuotationListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
