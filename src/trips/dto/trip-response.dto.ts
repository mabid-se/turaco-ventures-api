import { ApiProperty } from '@nestjs/swagger';
import { ContentCreatorDto } from '../../common/listing/content-creator.dto.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import {
  TRIP_CATEGORIES,
  TRIP_TYPES,
  type TripCategoryValue,
  type TripTypeValue,
} from '../trips.logic.js';
import {
  AdminDepartureDto,
  AdminTripDayDto,
  AdminTripInclusionDto,
} from './trip-content-response.dto.js';

export class TripDestinationRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Naran & Kaghan' })
  name!: string;

  @ApiProperty({ example: 'naran-kaghan' })
  slug!: string;
}

export class TripDestinationDetailDto extends TripDestinationRefDto {
  @ApiProperty({ example: true })
  isPublished!: boolean;
}

export class AdminTripImageDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'https://images.example.com/naran.jpg' })
  url!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Saif-ul-Malook at dawn' })
  caption!: string | null;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class TripImageListResponseDto {
  @ApiProperty({ type: [AdminTripImageDto] })
  data!: AdminTripImageDto[];
}

class AdminTripBaseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Naran Kaghan Family Getaway' })
  title!: string;

  @ApiProperty({ example: 'naran-kaghan-family-getaway' })
  slug!: string;

  @ApiProperty({ enum: TRIP_CATEGORIES, enumName: 'TripCategory', isArray: true })
  categories!: TripCategoryValue[];

  @ApiProperty({ enum: TRIP_TYPES, enumName: 'TripType', example: 'scheduled' })
  type!: TripTypeValue;

  @ApiProperty({ example: 4 })
  durationDays!: number;

  @ApiProperty({ example: 45_000, description: 'Default sell price, whole PKR' })
  basePrice!: number;

  @ApiProperty({ example: false })
  isPricePublic!: boolean;

  @ApiProperty({ example: false })
  isPublished!: boolean;

  @ApiProperty({ example: false })
  isFeatured!: boolean;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({
    type: ContentCreatorDto,
    nullable: true,
    description: 'Who added it; null for items added before this was recorded',
  })
  createdBy!: ContentCreatorDto | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  archivedAt!: string | null;

  @ApiProperty({ example: '2026-11-26T09:30:00.000Z' })
  updatedAt!: string;
}

export class AdminTripListItemDto extends AdminTripBaseDto {
  @ApiProperty({ type: String, nullable: true, example: 'https://images.example.com/naran.jpg' })
  coverImageUrl!: string | null;

  @ApiProperty({ type: [TripDestinationRefDto], description: 'Active linked destinations' })
  destinations!: TripDestinationRefDto[];

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2027-05-06',
    description:
      'M3-10: the earliest scheduled departure from today (Pakistan), full or not; null when none',
  })
  nextDepartureDate!: string | null;
}

export class AdminTripListResponseDto {
  @ApiProperty({ type: [AdminTripListItemDto] })
  data!: AdminTripListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class AdminTripDetailDto extends AdminTripBaseDto {
  @ApiProperty({ type: [String], example: ['Lahore', 'Islamabad'] })
  departureCities!: string[];

  @ApiProperty({ example: 'Four days by the lakes of Naran.' })
  description!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Every Thursday' })
  scheduleLabel!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'May to Sep' })
  bestSeason!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Custom groups of 10 or more' })
  cardNote!: string | null;

  @ApiProperty({ type: [String], example: ['Saif-ul-Malook', 'Babusar'] })
  highlights!: string[];

  @ApiProperty({
    type: [TripDestinationDetailDto],
    description: 'Active linked destinations, by name',
  })
  destinations!: TripDestinationDetailDto[];

  @ApiProperty({ type: [AdminTripImageDto], description: 'Active images; the first is the cover' })
  images!: AdminTripImageDto[];

  @ApiProperty({ type: [AdminTripDayDto], description: 'The itinerary by day number (M3-06)' })
  days!: AdminTripDayDto[];

  @ApiProperty({
    example: false,
    description: 'M3-10: true when the itinerary starts at Day 0 (the night before)',
  })
  startsNightBefore!: boolean;

  @ApiProperty({
    type: [AdminTripInclusionDto],
    description: 'Included and excluded lines in order',
  })
  inclusions!: AdminTripInclusionDto[];

  @ApiProperty({
    type: [AdminDepartureDto],
    description: 'Every departure, past, cancelled and completed too, by start date',
  })
  departures!: AdminDepartureDto[];

  @ApiProperty({ example: '2026-11-26T09:30:00.000Z' })
  createdAt!: string;
}
