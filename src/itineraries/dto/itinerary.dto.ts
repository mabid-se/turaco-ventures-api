import { ApiProperty } from '@nestjs/swagger';
import { TripMeal } from '../../generated/prisma/client.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';

export class ItineraryStopDto {
  @ApiProperty({ example: '07:00', description: 'Pakistan local time' })
  time!: string;

  @ApiProperty({ example: 'Pickup in Islamabad' })
  label!: string;
}

export class ItineraryDayDto {
  @ApiProperty({ example: 1 })
  dayNumber!: number;

  @ApiProperty({ type: String, nullable: true, example: '2027-07-05' })
  date!: string | null;

  @ApiProperty({ example: 'Islamabad to Naran' })
  title!: string;

  @ApiProperty()
  details!: string;

  @ApiProperty({ enum: TripMeal, isArray: true })
  meals!: TripMeal[];

  @ApiProperty({ type: String, nullable: true, example: 'Naran' })
  overnightPlace!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'About 7 hours on the road' })
  travelTime!: string | null;

  @ApiProperty({ type: [ItineraryStopDto] })
  stops!: ItineraryStopDto[];
}

export class ItineraryTripDto {
  @ApiProperty({ example: 'naran-kaghan-explorer' })
  slug!: string;

  @ApiProperty({ example: 'Naran Kaghan Explorer' })
  title!: string;

  @ApiProperty({ type: String, nullable: true })
  coverImageUrl!: string | null;
}

/** M5-02: the day-by-day plan of one booked trip. */
export class ItineraryDto {
  @ApiProperty({ format: 'uuid', description: 'The accepted quotation it comes from' })
  quotationId!: string;

  @ApiProperty({ example: 'QT-2026-0001' })
  quotationNumber!: string;

  @ApiProperty({ type: ItineraryTripDto })
  trip!: ItineraryTripDto;

  @ApiProperty({ type: String, nullable: true, example: '2027-07-05' })
  startDate!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '2027-07-09' })
  endDate!: string | null;

  @ApiProperty({ example: 2, description: 'Adults and children on the trip line' })
  people!: number;

  @ApiProperty({ type: [ItineraryDayDto] })
  days!: ItineraryDayDto[];
}

export class ItineraryListDto {
  @ApiProperty({
    type: [ItineraryDto],
    description: 'Upcoming soonest first, then past latest first, then undated',
  })
  data!: ItineraryDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
