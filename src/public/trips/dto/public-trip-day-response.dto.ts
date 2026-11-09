import { ApiProperty } from '@nestjs/swagger';
import { TripMeal } from '../../../generated/prisma/client.js';

export class PublicTripDayStopDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: '09:00',
    description: 'Pakistan local time in HH:mm',
    pattern: '^([01]\\d|2[0-3]):[0-5]\\d$',
  })
  time!: string;

  @ApiProperty({ example: 'Boat ride on Attabad Lake' })
  label!: string;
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

  @ApiProperty({
    type: [PublicTripDayStopDto],
    description: 'Timed stops for the day, ordered by sort order then time',
  })
  stops!: PublicTripDayStopDto[];
}
