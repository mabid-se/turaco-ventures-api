import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DestinationRegion, SeasonMonthState } from '../../generated/prisma/client.js';
import { ContentCreatorDto } from '../../common/listing/content-creator.dto.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';

export class AdminDestinationListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  name!: string;

  @ApiProperty({ example: 'hunza-valley' })
  slug!: string;

  @ApiProperty({ enum: DestinationRegion, example: DestinationRegion.gilgit_baltistan })
  region!: DestinationRegion;

  @ApiProperty({ example: 'Apricot orchards, Rakaposhi views and Attabad Lake.' })
  summary!: string;

  @ApiProperty({ example: true })
  isPublished!: boolean;

  @ApiProperty({ example: true })
  isFeatured!: boolean;

  @ApiProperty({ example: 1 })
  sortOrder!: number;

  @ApiProperty({ type: String, nullable: true, example: 'Apr–Oct' })
  bestSeason!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'https://images.example.com/hunza.jpg' })
  coverImageUrl!: string | null;

  @ApiProperty({
    type: ContentCreatorDto,
    nullable: true,
    description: 'Who added it; null for items added before this was recorded',
  })
  createdBy!: ContentCreatorDto | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  archivedAt!: string | null;

  @ApiProperty({ example: '2026-11-16T09:30:00.000Z' })
  updatedAt!: string;
}

export class AdminDestinationListResponseDto {
  @ApiProperty({ type: [AdminDestinationListItemDto] })
  data!: AdminDestinationListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class AdminDestinationImageDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'https://images.example.com/hunza.jpg' })
  url!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Rakaposhi at sunrise' })
  caption!: string | null;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class AdminAttractionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Altit Fort' })
  name!: string;

  @ApiProperty({ example: 'A historic fort above Karimabad.' })
  description!: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  imageUrl!: string | null;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class AdminDestinationDetailDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  name!: string;

  @ApiProperty({ example: 'hunza-valley' })
  slug!: string;

  @ApiProperty({ enum: DestinationRegion, example: DestinationRegion.gilgit_baltistan })
  region!: DestinationRegion;

  @ApiProperty({ example: 'Apricot orchards and mountain views.' })
  summary!: string;

  @ApiProperty({ example: 'Long destination page description.' })
  description!: string;

  @ApiProperty({ enum: SeasonMonthState, isArray: true, example: Array(12).fill('possible') })
  seasonMonths!: SeasonMonthState[];

  @ApiProperty({ type: String, nullable: true, example: 'Apr–Oct' })
  bestSeason!: string | null;

  @ApiProperty({ type: [String], example: ['Carry cash in smaller towns.'] })
  travelTips!: string[];

  @ApiPropertyOptional({ type: Number, nullable: true, example: 36.3167 })
  latitude!: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 74.65 })
  longitude!: number | null;

  @ApiProperty({ example: true })
  isFeatured!: boolean;

  @ApiProperty({ example: true })
  isPublished!: boolean;

  @ApiProperty({ example: 1 })
  sortOrder!: number;

  @ApiProperty({ type: [AdminDestinationImageDto] })
  images!: AdminDestinationImageDto[];

  @ApiProperty({ type: [AdminAttractionDto] })
  attractions!: AdminAttractionDto[];

  @ApiProperty({
    type: ContentCreatorDto,
    nullable: true,
    description: 'Who added it; null for items added before this was recorded',
  })
  createdBy!: ContentCreatorDto | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  archivedAt!: string | null;

  @ApiProperty({ example: '2026-11-16T09:30:00.000Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-11-16T09:30:00.000Z' })
  updatedAt!: string;
}

export class AttractionListResponseDto {
  @ApiProperty({ type: [AdminAttractionDto] })
  data!: AdminAttractionDto[];
}

export class DestinationImageListResponseDto {
  @ApiProperty({ type: [AdminDestinationImageDto] })
  data!: AdminDestinationImageDto[];
}
