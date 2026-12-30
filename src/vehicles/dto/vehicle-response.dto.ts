import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContentCreatorDto } from '../../common/listing/content-creator.dto.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import { VEHICLE_TYPES, type VehicleTypeValue } from '../vehicles.logic.js';

export class VehicleVendorRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Northern Wheels' })
  name!: string;

  @ApiProperty({ example: 'TVN-007' })
  code!: string;
}

export class AdminVehicleRateDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 22_000, description: 'Sell price per day, PKR' })
  pricePerDay!: number;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 17_000,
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

  @ApiProperty({ example: '2026-11-25T09:30:00.000Z' })
  updatedAt!: string;
}

export class AdminVehicleImageDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'https://images.example.com/prado.jpg' })
  url!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Front view' })
  caption!: string | null;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class VehicleImageListResponseDto {
  @ApiProperty({ type: [AdminVehicleImageDto] })
  data!: AdminVehicleImageDto[];
}

class AdminVehicleBaseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: 'toyota-prado',
    description: 'Its readable id in addresses; made from the first name, never changes',
  })
  slug!: string;

  @ApiProperty({ example: 'Toyota Prado' })
  name!: string;

  @ApiProperty({ enum: VEHICLE_TYPES, enumName: 'VehicleType', example: 'jeep' })
  type!: VehicleTypeValue;

  @ApiProperty({ example: 6, description: 'Passenger seats' })
  capacity!: number;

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

  @ApiProperty({ example: '2026-11-25T09:30:00.000Z' })
  updatedAt!: string;
}

export class AdminVehicleListItemDto extends AdminVehicleBaseDto {
  @ApiProperty({ type: VehicleVendorRefDto, nullable: true })
  vendor!: VehicleVendorRefDto | null;

  @ApiProperty({ type: String, nullable: true, example: 'https://images.example.com/prado.jpg' })
  coverImageUrl!: string | null;

  @ApiProperty({ example: 2, description: 'Active rates' })
  rateCount!: number;
}

export class AdminVehicleListResponseDto {
  @ApiProperty({ type: [AdminVehicleListItemDto] })
  data!: AdminVehicleListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class AdminVehicleDetailDto extends AdminVehicleBaseDto {
  @ApiProperty({ example: 'Four by four for the northern areas' })
  description!: string;

  @ApiProperty({ type: [String], example: ['AC', 'Roof rack'] })
  features!: string[];

  @ApiProperty({ type: VehicleVendorRefDto, nullable: true })
  vendor!: VehicleVendorRefDto | null;

  @ApiProperty({
    type: [AdminVehicleImageDto],
    description: 'Active images; the first is the cover',
  })
  images!: AdminVehicleImageDto[];

  @ApiProperty({
    type: [AdminVehicleRateDto],
    description: 'Active rates: always-valid first, then by start date',
  })
  rates!: AdminVehicleRateDto[];

  @ApiProperty({ example: '2026-11-25T09:30:00.000Z' })
  createdAt!: string;
}
