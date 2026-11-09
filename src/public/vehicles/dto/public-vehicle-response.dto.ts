import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { VehicleType } from '../../../generated/prisma/client.js';

export class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;

  @ApiProperty({ example: 134 })
  total!: number;
}

export class PublicVehicleImageDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'https://cdn.example.com/hiace.jpg' })
  url!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Optional gallery caption',
    example: 'Front view',
  })
  caption!: string | null;
}

export class PublicVehicleListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Toyota Hiace' })
  name!: string;

  @ApiProperty({ enum: VehicleType, example: VehicleType.van })
  type!: VehicleType;

  @ApiProperty({ example: 12 })
  capacity!: number;

  @ApiProperty({ example: 'Comfortable van for mountain roads.' })
  description!: string;

  @ApiProperty({ type: [String], example: ['Driver included', 'Air-conditioned'] })
  features!: string[];

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'https://cdn.example.com/hiace.jpg',
  })
  coverImageUrl!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'The lowest day rate that is valid today; null when prices are hidden on the website',
    example: 22_000,
  })
  startingPrice!: number | null;

  @ApiProperty({
    type: [PublicVehicleImageDto],
    description: 'Gallery images in display order, with optional captions',
  })
  images!: PublicVehicleImageDto[];
}

export class PublicVehicleListResponseDto {
  @ApiProperty({ type: [PublicVehicleListItemDto] })
  data!: PublicVehicleListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
