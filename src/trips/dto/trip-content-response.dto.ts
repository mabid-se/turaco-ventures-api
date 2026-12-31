import { ApiProperty } from '@nestjs/swagger';
import {
  DEPARTURE_STATUSES,
  INCLUSION_KINDS,
  TRIP_MEALS,
  type DepartureStatusValue,
  type InclusionKindValue,
  type TripMealValue,
} from '../trip-content.logic.js';

export class AdminTripDayStopDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;

  @ApiProperty({ example: '07:30', description: '`HH:mm`, Pakistan local time' })
  time!: string;

  @ApiProperty({ example: 'Pickup in Islamabad' })
  label!: string;
}

export class AdminTripDayDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 1 })
  dayNumber!: number;

  @ApiProperty({ example: 'Islamabad to Naran' })
  title!: string;

  @ApiProperty({ example: 'Drive through Balakot and Kaghan.' })
  details!: string;

  @ApiProperty({ enum: TRIP_MEALS, enumName: 'TripMeal', isArray: true, example: ['dinner'] })
  meals!: TripMealValue[];

  @ApiProperty({ type: String, nullable: true, example: 'Naran' })
  overnightPlace!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'About 7 hours on the road' })
  travelTime!: string | null;

  @ApiProperty({ type: [AdminTripDayStopDto], description: 'In the order staff gave them' })
  stops!: AdminTripDayStopDto[];
}

export class TripDayListResponseDto {
  @ApiProperty({ type: [AdminTripDayDto] })
  data!: AdminTripDayDto[];

  @ApiProperty({
    example: false,
    description: 'M3-10: true when the itinerary starts at Day 0 (the night before)',
  })
  startsNightBefore!: boolean;
}

export class AdminTripInclusionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: INCLUSION_KINDS, enumName: 'TripInclusionKind', example: 'included' })
  kind!: InclusionKindValue;

  @ApiProperty({ example: 'Transport in a Hiace' })
  text!: string;

  @ApiProperty({ example: 0 })
  sortOrder!: number;
}

export class TripInclusionListResponseDto {
  @ApiProperty({ type: [AdminTripInclusionDto] })
  data!: AdminTripInclusionDto[];
}

export class AdminDepartureDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  tripId!: string;

  @ApiProperty({ example: 'naran-kaghan-explorer' })
  tripSlug!: string;

  @ApiProperty({ type: String, format: 'date', example: '2027-04-10' })
  startDate!: string;

  @ApiProperty({ example: 25 })
  seatsTotal!: number;

  @ApiProperty({ example: 6, description: 'Entered by staff; never more than seatsTotal' })
  seatsTaken!: number;

  @ApiProperty({ type: Number, nullable: true, example: 42_000, description: 'Whole PKR' })
  priceOverride!: number | null;

  @ApiProperty({ enum: DEPARTURE_STATUSES, enumName: 'DepartureStatus', example: 'scheduled' })
  status!: DepartureStatusValue;

  @ApiProperty({ example: '2026-11-26T09:30:00.000Z' })
  updatedAt!: string;
}
