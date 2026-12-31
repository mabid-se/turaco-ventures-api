import { ApiProperty } from '@nestjs/swagger';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { VENDOR_TYPES } from '../vendors.logic.js';

/** A hotel or vehicle linked to a vendor: just enough for a chip in the UI. */
export class VendorLinkDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Karim Inn Skardu' })
  name!: string;

  @ApiProperty({ example: 'karim-inn-skardu' })
  slug!: string;
}

export class VendorListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'TVN-001' })
  code!: string;

  @ApiProperty({ example: 'Karim Hotel Skardu' })
  name!: string;

  @ApiProperty({ enum: VENDOR_TYPES, isArray: true, example: ['hotel', 'restaurant'] })
  types!: string[];

  @ApiProperty({ type: String, nullable: true, example: 'Karim Baig' })
  contactPerson!: string | null;

  @ApiProperty({ example: '+923001234567' })
  phone!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Skardu' })
  city!: string | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  archivedAt!: string | null;

  @ApiProperty({ example: '2026-11-15T09:30:00.000Z' })
  updatedAt!: string;
}

export class VendorListResponseDto {
  @ApiProperty({ type: [VendorListItemDto] })
  data!: VendorListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class VendorDetailResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'TVN-001' })
  code!: string;

  @ApiProperty({ example: 'Karim Hotel Skardu' })
  name!: string;

  @ApiProperty({ enum: VENDOR_TYPES, isArray: true, example: ['hotel', 'restaurant'] })
  types!: string[];

  @ApiProperty({ type: String, nullable: true, example: 'Karim Baig' })
  contactPerson!: string | null;

  @ApiProperty({ example: '+923001234567' })
  phone!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Ali (manager)' })
  secondaryContactName!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '+923451234567' })
  secondaryPhone!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Skardu' })
  city!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Near Shangrila Chowk, Skardu Road' })
  address!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Prefers WhatsApp.' })
  notes!: string | null;

  @ApiProperty({
    type: [VendorLinkDto],
    example: [{ id: 'uuid', name: 'Karim Inn Skardu', slug: 'karim-inn-skardu' }],
  })
  hotels!: VendorLinkDto[];

  @ApiProperty({ type: [VendorLinkDto], example: [] })
  vehicles!: VendorLinkDto[];

  @ApiProperty({ type: String, nullable: true, example: null })
  archivedAt!: string | null;

  @ApiProperty({ example: '2026-11-15T09:30:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-11-15T09:30:00.000Z' })
  updatedAt!: string;
}
