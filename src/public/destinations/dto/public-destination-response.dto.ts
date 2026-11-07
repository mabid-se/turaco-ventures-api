import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DestinationRegion } from '../../../generated/prisma/client.js';

export class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;

  @ApiProperty({ example: 134 })
  total!: number;
}

export class PublicDestinationListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  name!: string;

  @ApiProperty({ example: 'hunza-valley' })
  slug!: string;

  @ApiProperty({ enum: DestinationRegion, example: DestinationRegion.gilgit_baltistan })
  region!: DestinationRegion;

  @ApiProperty({ example: 'Karimabad, forts and the pass to China.' })
  summary!: string;

  @ApiProperty({ example: true })
  isFeatured!: boolean;

  @ApiPropertyOptional({
    type: String,
    description: 'Card image, or null when the destination has no photos yet',
    example: 'https://cdn.example.com/hunza.jpg',
    nullable: true,
  })
  coverImageUrl!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Best travel season for the destination, for example April to October',
    example: 'April to October',
  })
  bestSeason!: string | null;

  @ApiProperty({
    type: Number,
    description: 'How many published, non-archived trips include this destination',
    example: 3,
  })
  tripCount!: number;
}

export class PublicDestinationListResponseDto {
  @ApiProperty({ type: [PublicDestinationListItemDto] })
  data!: PublicDestinationListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class PublicDestinationImageDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'https://cdn.example.com/hunza.jpg' })
  url!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class PublicAttractionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Baltit Fort' })
  name!: string;

  @ApiProperty({ example: 'A restored fort above Karimabad.' })
  description!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'https://cdn.example.com/baltit.jpg',
  })
  imageUrl!: string | null;
}

export class PublicDestinationHotelDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Eagle Nest' })
  name!: string;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 4 })
  starRating!: number | null;

  @ApiProperty({ example: 'Duikar, Hunza' })
  address!: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'https://cdn.example.com/eagle.jpg',
  })
  coverImageUrl!: string | null;
}

export class PublicDestinationDetailDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  name!: string;

  @ApiProperty({ example: 'hunza-valley' })
  slug!: string;

  @ApiProperty({ enum: DestinationRegion, example: DestinationRegion.gilgit_baltistan })
  region!: DestinationRegion;

  @ApiProperty({ example: 'Karimabad, forts and the pass to China.' })
  summary!: string;

  @ApiProperty({ example: 'The long description shown on the destination page.' })
  description!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'April to October' })
  bestSeason!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Carry cash; ATMs are rare.' })
  travelTips!: string | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 36.3167 })
  latitude!: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 74.65 })
  longitude!: number | null;

  @ApiProperty({ example: true })
  isFeatured!: boolean;

  @ApiProperty({ type: [PublicDestinationImageDto] })
  images!: PublicDestinationImageDto[];

  @ApiProperty({ type: [PublicAttractionDto] })
  attractions!: PublicAttractionDto[];

  @ApiProperty({ type: [PublicDestinationHotelDto] })
  hotels!: PublicDestinationHotelDto[];
}

export class PublicDestinationDetailResponseDto {
  @ApiProperty({ type: PublicDestinationDetailDto })
  data!: PublicDestinationDetailDto;
}
