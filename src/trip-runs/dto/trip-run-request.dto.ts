import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import { ModeParam, ValuesParam } from '../../common/listing/list-filter.decorators.js';
import { toQueryList } from '../../common/listing/list-filter.logic.js';
import { trimString } from '../../destinations/dto/create-destination.dto.js';
import type { FilterMode } from '../../leads/lead-list.logic.js';
import {
  CUSTOMER_NAME_MAX,
  CUSTOMER_NAME_MIN,
  NOTES_MAX,
  PEOPLE_MAX,
  PEOPLE_MIN,
  TITLE_MAX,
  TITLE_MIN,
  TRIP_RUN_STATUSES,
  type TripRunStatusValue,
} from '../trip-runs.logic.js';
import { STAFF_MAX } from '../trip-run-staff.logic.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'must be a date like 2026-05-12';
const STAFF_PATTERN = /^(me|none|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** The fields staff can type; on create they override what a quotation or departure fills in. */
class TripRunFieldsDto {
  @ApiPropertyOptional({ example: 'Hunza Valley (Khan family)', minLength: TITLE_MIN })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(TITLE_MIN)
  @MaxLength(TITLE_MAX)
  title?: string;

  @ApiPropertyOptional({ example: '2027-02-01', description: 'First day (Pakistan date)' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  startDate?: string;

  @ApiPropertyOptional({ example: '2027-02-03', description: 'Last day, not before the start' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  endDate?: string;

  @ApiPropertyOptional({
    example: 'Ayesha Khan',
    description: 'The customer or group name',
    minLength: CUSTOMER_NAME_MIN,
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(CUSTOMER_NAME_MIN)
  @MaxLength(CUSTOMER_NAME_MAX)
  customerName?: string;

  @ApiPropertyOptional({ example: 4, minimum: PEOPLE_MIN, maximum: PEOPLE_MAX })
  @IsOptional()
  @IsInt()
  @Min(PEOPLE_MIN)
  @Max(PEOPLE_MAX)
  peopleCount?: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Jeep from Skardu booked',
    maxLength: NOTES_MAX,
  })
  @IsOptional()
  @IsString()
  @MaxLength(NOTES_MAX)
  notes?: string | null;
}

/**
 * M6-01: from scratch send every field; with `quotationId` or `departureId`
 * (not both) the missing fields are filled from it.
 */
export class CreateTripRunDto extends TripRunFieldsDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'An accepted quotation' })
  @IsOptional()
  @IsUUID()
  quotationId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'A scheduled departure' })
  @IsOptional()
  @IsUUID()
  departureId?: string;
}

/** M6-01: every field optional; send at least one. Links never change. */
export class UpdateTripRunDto extends TripRunFieldsDto {
  @ApiPropertyOptional({ enum: TRIP_RUN_STATUSES, enumName: 'TripRunStatus' })
  @IsOptional()
  @IsIn(TRIP_RUN_STATUSES)
  status?: TripRunStatusValue;
}

export class ListTripRunsQueryDto extends PageQueryDto {
  @ValuesParam({
    values: TRIP_RUN_STATUSES,
    enumName: 'TripRunStatus',
    description: 'One or more statuses',
    example: ['planned'],
  })
  status?: TripRunStatusValue[];

  @ModeParam()
  statusMode?: FilterMode;

  @ApiPropertyOptional({ description: 'Title, customer name or number', example: 'hunza' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ example: '2027-01-01', description: 'Runs starting on or after' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  from?: string;

  @ApiPropertyOptional({ example: '2027-01-31', description: 'Runs starting on or before' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  to?: string;

  @ApiPropertyOptional({
    description:
      'M6-01b: one or more of `me`, `none` (nobody on the run) or a user id; any of them matches',
    type: [String],
    example: ['me'],
  })
  @IsOptional()
  @Transform(toQueryList)
  @ArrayMaxSize(STAFF_MAX)
  @Matches(STAFF_PATTERN, { each: true, message: 'staff must be me, none or a user id' })
  staff?: string[];

  @ModeParam()
  staffMode?: FilterMode;
}

/** M6-01b: the whole staff list; people left out are removed. */
export class ReplaceTripRunStaffDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: STAFF_MAX,
    description: 'Every operations person on the run, each once; an empty list removes everyone',
  })
  @IsArray()
  @ArrayMaxSize(STAFF_MAX)
  @ArrayUnique((id: unknown) => String(id).toLowerCase(), { message: 'userIds must not repeat' })
  @IsUUID('all', { each: true })
  userIds!: string[];
}
