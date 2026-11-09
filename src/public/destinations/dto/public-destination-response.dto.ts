import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DestinationRegion } from '../../../generated/prisma/client.js';
import { PublicHotelListItemDto } from '../../hotels/dto/public-hotel-response.dto.js';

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
    description: 'Best travel season built from the best months, for example Apr–Sep',
    example: 'Apr–Sep',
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

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Optional gallery caption',
    example: 'Baltit Fort above Karimabad',
  })
  caption!: string | null;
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

  @ApiPropertyOptional({ type: String, nullable: true, example: 'Apr–Sep' })
  bestSeason!: string | null;

  @ApiProperty({
    enum: ['best', 'possible', 'closed'],
    isArray: true,
    description: 'Twelve month states from January',
    example: ['possible', 'possible', 'possible', 'best', 'best', 'best'],
  })
  seasonMonths!: Array<'best' | 'possible' | 'closed'>;

  @ApiProperty({
    type: [String],
    description: 'Practical tips shown as a list',
    example: ['Carry cash; ATMs are rare.'],
  })
  travelTips!: string[];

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

  @ApiProperty({ type: [PublicHotelListItemDto] })
  hotels!: PublicHotelListItemDto[];
}

export class PublicDestinationDetailResponseDto {
  @ApiProperty({ type: PublicDestinationDetailDto })
  data!: PublicDestinationDetailDto;
}
