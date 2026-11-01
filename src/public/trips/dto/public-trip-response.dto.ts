import { ApiProperty } from '@nestjs/swagger';
import {
  DepartureStatus,
  DestinationRegion,
  TripCategory,
  TripInclusionKind,
  TripMeal,
  TripType,
} from '../../../generated/prisma/client.js';

export class PaginationMetaDto {
  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  pageSize!: number;

  @ApiProperty({ example: 134 })
  total!: number;
}

export class PublicTripListItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Naran Weekend' })
  title!: string;

  @ApiProperty({ example: 'naran-weekend' })
  slug!: string;

  @ApiProperty({ enum: TripCategory, isArray: true, example: [TripCategory.families] })
  categories!: TripCategory[];

  @ApiProperty({ enum: TripType, example: TripType.scheduled })
  type!: TripType;

  @ApiProperty({ example: 3 })
  durationDays!: number;

  @ApiProperty({ example: 'Islamabad' })
  startCity!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Every Thursday' })
  scheduleLabel!: string | null;

  @ApiProperty({ type: [String], example: ['Saif-ul-Malook', 'Babusar views'] })
  highlights!: string[];

  @ApiProperty({ example: true })
  isFeatured!: boolean;

  @ApiProperty({ type: String, nullable: true, example: 'https://cdn.example.com/naran.jpg' })
  coverImageUrl!: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: "The trip's default package price; null when the price is hidden",
    example: 50_000,
  })
  defaultPrice!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'The lowest public starting price; null when the price is hidden',
    example: 45_000,
  })
  startingPrice!: number | null;
}

export class PublicTripListResponseDto {
  @ApiProperty({ type: [PublicTripListItemDto] })
  data!: PublicTripListItemDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}

export class PublicTripDestinationDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hunza Valley' })
  name!: string;

  @ApiProperty({ example: 'hunza-valley' })
  slug!: string;

  @ApiProperty({ enum: DestinationRegion, example: DestinationRegion.gilgit_baltistan })
  region!: DestinationRegion;

  @ApiProperty({ example: 'Forts and views' })
  summary!: string;
}

export class PublicTripImageDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'https://cdn.example.com/hunza.jpg' })
  url!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class PublicTripDayDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 1 })
  dayNumber!: number;

  @ApiProperty({ example: 'Arrival in Hunza' })
  title!: string;

  @ApiProperty({ example: 'Drive from Islamabad and check in.' })
  details!: string;

  @ApiProperty({ enum: TripMeal, isArray: true, example: [TripMeal.breakfast] })
  meals!: TripMeal[];

  @ApiProperty({ type: String, nullable: true, example: 'Karimabad' })
  overnightPlace!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'About 7 hours on the road' })
  travelTime!: string | null;
}

export class PublicTripInclusionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Transport from Islamabad' })
  text!: string;

  @ApiProperty({ enum: TripInclusionKind, example: TripInclusionKind.included })
  kind!: TripInclusionKind;
}

export class PublicTripDepartureDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '2027-03-15', description: 'Calendar date (YYYY-MM-DD)' })
  startDate!: string;

  @ApiProperty({ example: 20 })
  seatsTotal!: number;

  @ApiProperty({ example: 4 })
  seatsTaken!: number;

  @ApiProperty({ enum: DepartureStatus, example: DepartureStatus.scheduled })
  status!: DepartureStatus;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'The departure price; null when the trip price is hidden',
    example: 45_000,
  })
  departurePrice!: number | null;
}

export class PublicTripDetailDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Hunza Five Days' })
  title!: string;

  @ApiProperty({ example: 'hunza-five-days' })
  slug!: string;

  @ApiProperty({ example: 'The full Hunza package.' })
  description!: string;

  @ApiProperty({ enum: TripCategory, isArray: true, example: [TripCategory.families] })
  categories!: TripCategory[];

  @ApiProperty({ enum: TripType, example: TripType.both })
  type!: TripType;

  @ApiProperty({ example: 5 })
  durationDays!: number;

  @ApiProperty({ example: 'Islamabad' })
  startCity!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Every Thursday' })
  scheduleLabel!: string | null;

  @ApiProperty({ type: [String], example: ['Baltit Fort', 'Attabad Lake'] })
  highlights!: string[];

  @ApiProperty({ example: true })
  isFeatured!: boolean;

  @ApiProperty({ type: Number, nullable: true, example: 80_000 })
  defaultPrice!: number | null;

  @ApiProperty({ type: Number, nullable: true, example: 75_000 })
  startingPrice!: number | null;

  @ApiProperty({ type: [PublicTripDestinationDto] })
  destinations!: PublicTripDestinationDto[];

  @ApiProperty({ type: [PublicTripImageDto] })
  images!: PublicTripImageDto[];

  @ApiProperty({ type: [PublicTripDayDto] })
  itineraryDays!: PublicTripDayDto[];

  @ApiProperty({ type: [PublicTripInclusionDto] })
  inclusions!: PublicTripInclusionDto[];

  @ApiProperty({ type: [PublicTripDepartureDto] })
  departures!: PublicTripDepartureDto[];
}

export class PublicTripDetailResponseDto {
  @ApiProperty({ type: PublicTripDetailDto })
  data!: PublicTripDetailDto;
}
