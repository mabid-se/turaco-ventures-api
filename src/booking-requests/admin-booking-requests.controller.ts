import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { AdminBookingRequestsService } from './admin-booking-requests.service.js';
import { BOOKING_REQUEST_NOT_FOUND_MESSAGE } from './booking-requests.logic.js';
import { QUOTATION_OTHER_CUSTOMER_MESSAGE } from './booking-status.logic.js';
import {
  AdminBookingRequestDto,
  AdminBookingRequestListDto,
  ListBookingRequestsQueryDto,
  UpdateBookingRequestDto,
} from './dto/admin-booking-request.dto.js';

/** M5-05: every booking request, for staff. */
@ApiTags('Admin Booking Requests')
@Controller('admin/booking-requests')
export class AdminBookingRequestsController {
  constructor(private readonly requests: AdminBookingRequestsService) {}

  @Get()
  @RequirePermission('booking-requests:read')
  @ApiOperation({
    operationId: 'listBookingRequests',
    summary: 'Booking requests, newest first, with filters and search',
  })
  @ApiOkResponse({ type: AdminBookingRequestListDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter' })
  list(@Query() query: ListBookingRequestsQueryDto): Promise<AdminBookingRequestListDto> {
    return this.requests.list(query);
  }

  @Get(':id')
  @RequirePermission('booking-requests:read')
  @ApiOperation({ operationId: 'getBookingRequest', summary: 'One booking request' })
  @ApiOkResponse({ type: AdminBookingRequestDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: BOOKING_REQUEST_NOT_FOUND_MESSAGE })
  getOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<AdminBookingRequestDto> {
    return this.requests.findOne(id);
  }

  @Patch(':id')
  @RequirePermission('booking-requests:update')
  @ApiOperation({
    operationId: 'updateBookingRequest',
    summary: 'Confirm or cancel (with a reason), and link or unlink a quotation',
  })
  @ApiOkResponse({ type: AdminBookingRequestDto })
  @ApiBadRequestResponse({ description: 'Empty body, no cancel reason, or a non-UUID id' })
  @ApiNotFoundResponse({
    description: `${BOOKING_REQUEST_NOT_FOUND_MESSAGE} or Quotation not found`,
  })
  @ApiConflictResponse({ description: 'This request is already confirmed or cancelled' })
  @ApiUnprocessableEntityResponse({ description: QUOTATION_OTHER_CUSTOMER_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateBookingRequestDto,
    @CurrentUser() user: SessionUser,
  ): Promise<AdminBookingRequestDto> {
    return this.requests.update(id, dto, user);
  }
}
