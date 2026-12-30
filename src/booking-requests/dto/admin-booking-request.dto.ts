import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PageQueryDto } from '../../common/http/page-query.dto.js';
import { ModeParam, ValuesParam } from '../../common/listing/list-filter.decorators.js';
import { BookingRequestStatus } from '../../generated/prisma/client.js';
import type { FilterMode } from '../../leads/lead-list.logic.js';
import { PaginationMetaDto } from '../../public/destinations/dto/public-destination-response.dto.js';
import {
  CANCEL_REASON_MAX,
  STAFF_STATUS_TARGETS,
  type StaffStatusTarget,
} from '../booking-status.logic.js';
import { BookingRequestDto } from './booking-request-response.dto.js';

export const BOOKING_KINDS = ['trip', 'hotel', 'vehicle'] as const;

export class ListBookingRequestsQueryDto extends PageQueryDto {
  @ValuesParam({
    values: Object.values(BookingRequestStatus),
    enumName: 'BookingRequestStatus',
    description: 'One or more statuses',
    example: ['pending'],
  })
  status?: BookingRequestStatus[];

  @ModeParam()
  statusMode?: FilterMode;

  @ValuesParam({
    values: BOOKING_KINDS,
    enumName: 'BookingItemKind',
    description: 'Trip, hotel or vehicle requests',
    example: ['trip'],
  })
  kind?: Array<(typeof BOOKING_KINDS)[number]>;

  @ModeParam()
  kindMode?: FilterMode;

  @ApiPropertyOptional({
    description: "Customer's name, email or phone, or the request's number",
    example: 'ayesha',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

/** M5-05: every field is optional; send at least one. */
export class UpdateBookingRequestDto {
  @ApiPropertyOptional({ enum: STAFF_STATUS_TARGETS, enumName: 'BookingRequestStatusChange' })
  @IsOptional()
  @IsIn(STAFF_STATUS_TARGETS)
  status?: StaffStatusTarget;

  @ApiPropertyOptional({
    description: 'Required when cancelling: 5 to 300 characters, shown to the customer',
    example: 'The hotel is fully booked on these dates',
  })
  @IsOptional()
  @IsString()
  @MaxLength(CANCEL_REASON_MAX)
  cancelReason?: string;

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'A quotation of the same customer; `null` unlinks',
  })
  @IsOptional()
  @IsUUID()
  quotationId?: string | null;
}

export class BookingCustomerDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ayesha Khan' })
  name!: string;

  @ApiProperty({ example: 'ayesha@example.com' })
  email!: string;

  @ApiProperty({ type: String, nullable: true, example: '+923001112233' })
  phone!: string | null;

  @ApiProperty({ type: String, nullable: true })
  image!: string | null;
}

export class BookingStaffRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Sara Ali' })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  image!: string | null;
}

/** M5-05: a booking request as staff see it. */
export class AdminBookingRequestDto extends BookingRequestDto {
  @ApiProperty({ type: BookingCustomerDto })
  customer!: BookingCustomerDto;

  @ApiProperty({ type: BookingStaffRefDto, nullable: true, description: 'Who last changed it' })
  updatedBy!: BookingStaffRefDto | null;

  @ApiProperty({ example: '2026-12-03T10:05:00.000Z' })
  updatedAt!: string;
}

export class AdminBookingRequestListDto {
  @ApiProperty({ type: [AdminBookingRequestDto], description: 'Newest first' })
  data!: AdminBookingRequestDto[];

  @ApiProperty({ type: PaginationMetaDto })
  meta!: PaginationMetaDto;
}
