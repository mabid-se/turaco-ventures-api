import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { trimToNull } from '../../hotels/dto/hotel-input.helpers.js';
import {
  STOP_TIME_MESSAGE,
  STOP_TIME_PATTERN,
  TRIP_MEALS,
  type TripMealValue,
} from '../trip-content.logic.js';
import { MAX_DURATION_DAYS, RequiredText } from './trip-input.rules.js';
import {
  RICH_TEXT_LIMITS,
  RichText,
  richTextDoc,
} from '../../common/rich-text/rich-text.decorator.js';

export class TripDayStopInputDto {
  @ApiProperty({ example: '07:30', description: '`HH:mm` from 00:00 to 23:59, Pakistan time' })
  @IsString()
  @Matches(STOP_TIME_PATTERN, { message: STOP_TIME_MESSAGE })
  time!: string;

  @ApiProperty({ example: 'Pickup in Islamabad', minLength: 1, maxLength: 120 })
  @RequiredText(120)
  label!: string;
}

export class TripDayInputDto {
  @ApiProperty({ example: 'Islamabad to Naran', minLength: 1, maxLength: 120 })
  @RequiredText(120)
  title!: string;

  @ApiProperty({
    example: '<p>Drive through Balakot and Kaghan.</p>',
    minLength: 1,
    ...richTextDoc(RICH_TEXT_LIMITS.dayDetails.textMax, RICH_TEXT_LIMITS.dayDetails.htmlMax),
  })
  @RichText({ label: 'Details', ...RICH_TEXT_LIMITS.dayDetails, required: true })
  details!: string;

  @ApiPropertyOptional({ enum: TRIP_MEALS, enumName: 'TripMeal', isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(TRIP_MEALS, { each: true })
  meals?: TripMealValue[];

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80, example: 'Naran' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  overnightPlace?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 80, example: 'About 7 hours' })
  @IsOptional()
  @Transform(trimToNull)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  travelTime?: string | null;

  @ApiPropertyOptional({ type: [TripDayStopInputDto], maxItems: 15 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(15)
  @ValidateNested({ each: true })
  @Type(() => TripDayStopInputDto)
  stops?: TripDayStopInputDto[];
}

/** The whole itinerary in order: day 1 (or Day 0, M3-10) first. `[]` clears it. */
export class ReplaceTripDaysDto {
  @ApiProperty({
    type: [TripDayInputDto],
    maxItems: MAX_DURATION_DAYS + 1,
    description: 'One day per trip day, plus Day 0 first when `startsNightBefore` is true',
  })
  @IsArray()
  @ArrayMaxSize(MAX_DURATION_DAYS + 1)
  @ValidateNested({ each: true })
  @Type(() => TripDayInputDto)
  days!: TripDayInputDto[];

  @ApiPropertyOptional({
    default: false,
    description: 'M3-10: the trip leaves the night before, so the first day is Day 0',
  })
  @IsOptional()
  @IsBoolean({ message: 'startsNightBefore must be true or false' })
  startsNightBefore?: boolean;
}
