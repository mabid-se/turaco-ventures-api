import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContentCreatorDto } from '../../common/listing/content-creator.dto.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';

export class HotelDestinationRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Gilgit' })
  name!: string;

  @ApiProperty({ example: 'gilgit' })
  slug!: string;
}

export class HotelVendorRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Serena Hotels' })
  name!: string;

  @ApiProperty({ example: 'TVN-007' })
  code!: string;
}

export class AdminHotelRateDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 12_000, description: 'Sell price per room per night, PKR' })
  pricePerNight!: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 9_000,
    description: 'Only present for the super admin; the key is missing for everyone else',
  })
  costPrice?: number | null;

  @ApiProperty({ type: String, format: 'date', nullable: true, example: '2026-06-01' })
  validFrom!: string | null;

  @ApiProperty({ type: String, format: 'date', nullable: true, example: '2026-08-31' })
  validTo!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Summer peak' })
  seasonLabel!: string | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  archivedAt!: string | null;

  @ApiProperty({ example: '2026-11-23T09:30:00.000Z' })
  updatedAt!: string;
}

export class AdminHotelRoomTypeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Deluxe' })
  name!: string;

  @ApiProperty({ example: 2, description: 'Guests per room' })
  capacity!: number;

  @ApiProperty({
    type: [AdminHotelRateDto],
    description: 'Active rates: always-valid first, then by start date',
  })
  rates!: AdminHotelRateDto[];

  @ApiProperty({ type: String, nullable: true, example: null })
  archivedAt!: string | null;

  @ApiProperty({ example: '2026-11-23T09:30:00.000Z' })
  updatedAt!: string;
}

export class AdminHotelImageDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'https://images.example.com/serena.jpg' })
  url!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Lobby' })
  caption!: string | null;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class HotelImageListResponseDto {
  @ApiProperty({ type: [AdminHotelImageDto] })
  data!: AdminHotelImageDto[];
}

class AdminHotelBaseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: 'pine-park-shogran',
    description: 'Its readable id in addresses; made from the first name, never changes',
  })
  slug!: string;

  @ApiProperty({ example: 'Serena Gilgit' })
  name!: string;

  @ApiProperty({ example: 'Jutial, Gilgit' })
  address!: string;

  @ApiProperty({ type: Number, nullable: true, example: 4 })
  starRating!: number | null;

  @ApiProperty({ type: HotelDestinationRefDto })
  destination!: HotelDestinationRefDto;

  @ApiProperty({ example: false })
  isPublished!: boolean;

  @ApiProperty({ example: false })
  isPricePublic!: boolean;

  @ApiProperty({
    type: ContentCreatorDto,
    nullable: true,
    description: 'Who added it; null for items added before this was recorded',
  })
  createdBy!: ContentCreatorDto | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  archivedAt!: string | null;

  @ApiProperty({ example: '2026-11-23T09:30:00.000Z' })
  updatedAt!: string;
}

export class AdminHotelListItemDto extends AdminHotelBaseDto {
  @ApiProperty({ type: HotelVendorRefDto, nullable: true })
  vendor!: HotelVendorRefDto | null;

  @ApiProperty({ type: String, nullable: true, example: 'https://images.example.com/serena.jpg' })
  coverImageUrl!: string | null;

  @ApiProperty({ example: 3, description: 'Active room types' })
  roomTypeCount!: number;
}

export class AdminHotelListResponseDto {
  @ApiProperty({ type: [AdminHotelListItemDto] })
  data!: AdminHotelListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class AdminHotelDetailDto extends AdminHotelBaseDto {
  @ApiProperty({ type: [String], example: ['Wi-Fi', 'Parking'] })
  amenities!: string[];

  @ApiProperty({ type: HotelVendorRefDto, nullable: true })
  vendor!: HotelVendorRefDto | null;

  @ApiProperty({ type: [AdminHotelImageDto], description: 'Active images; the first is the cover' })
  images!: AdminHotelImageDto[];

  @ApiProperty({ type: [AdminHotelRoomTypeDto], description: 'Active room types by name' })
  roomTypes!: AdminHotelRoomTypeDto[];

  @ApiProperty({ example: '2026-11-23T09:30:00.000Z' })
  createdAt!: string;
}
