import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;

  @ApiProperty({ example: 134 })
  total!: number;
}

export class PublicHotelDestinationDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  name!: string;

  @ApiProperty({ example: 'hunza-valley' })
  slug!: string;
}

export class PublicHotelImageDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'https://cdn.example.com/eagle.jpg' })
  url!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Optional gallery caption',
    example: 'Sunset from the terrace',
  })
  caption!: string | null;
}

export class PublicHotelRoomTypeDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Deluxe' })
  name!: string;

  @ApiProperty({ example: 2 })
  capacity!: number;
}

export class PublicHotelListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Eagle Nest' })
  name!: string;

  @ApiProperty({ type: PublicHotelDestinationDto })
  destination!: PublicHotelDestinationDto;

  @ApiProperty({ example: 'Duikar, Hunza' })
  address!: string;

  @ApiPropertyOptional({ type: Number, nullable: true, example: 4 })
  starRating!: number | null;

  @ApiProperty({ type: [String], example: ['Wi-Fi', 'Breakfast'] })
  amenities!: string[];

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'https://cdn.example.com/eagle.jpg',
  })
  coverImageUrl!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'The lowest room price per night that is valid today; null when prices are hidden on the website',
    example: 12_500,
  })
  startingPrice!: number | null;

  @ApiProperty({
    type: [PublicHotelImageDto],
    description: 'Gallery images in display order, with optional captions',
  })
  images!: PublicHotelImageDto[];

  @ApiProperty({
    type: [PublicHotelRoomTypeDto],
    description: 'Bookable room types, ordered by name; archived room types are hidden',
  })
  roomTypes!: PublicHotelRoomTypeDto[];
}

export class PublicHotelListResponseDto {
  @ApiProperty({ type: [PublicHotelListItemDto] })
  data!: PublicHotelListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
