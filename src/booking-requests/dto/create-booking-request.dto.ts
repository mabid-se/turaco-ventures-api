import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import { BookingRequestStatus } from '../../generated/prisma/client.js';
import { MAX_PEOPLE, MIN_PEOPLE, NOTES_MAX_LENGTH } from '../booking-requests.logic.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = 'must be a date like 2026-05-12';

/** M5-04: send exactly one of `tripId`, `hotelId` or `vehicleId`. */
export class CreateBookingRequestDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'A published trip' })
  @IsOptional()
  @IsUUID()
  tripId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'A published hotel' })
  @IsOptional()
  @IsUUID()
  hotelId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'A published vehicle' })
  @IsOptional()
  @IsUUID()
  vehicleId?: string;

  @ApiProperty({ example: '2027-05-12', description: 'Today (Pakistan date) or later' })
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  travelStartDate!: string;

  @ApiPropertyOptional({ example: '2027-05-16', description: 'Not before the start date' })
  @IsOptional()
  @Matches(DATE_ONLY, { message: DATE_MESSAGE })
  travelEndDate?: string;

  @ApiProperty({ example: 2, minimum: MIN_PEOPLE, maximum: MAX_PEOPLE })
  @IsInt()
  @Min(MIN_PEOPLE)
  @Max(MAX_PEOPLE)
  people!: number;

  @ApiPropertyOptional({ example: 'Two rooms, one with an extra bed', maxLength: NOTES_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @MaxLength(NOTES_MAX_LENGTH)
  notes?: string;
}

export class ListMyBookingRequestsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: BookingRequestStatus, description: 'Only this status' })
  @IsOptional()
  @IsIn(Object.values(BookingRequestStatus))
  status?: BookingRequestStatus;
}
