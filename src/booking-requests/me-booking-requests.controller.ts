import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import {
  BOOKING_REQUEST_NOT_FOUND_MESSAGE,
  DUPLICATE_REQUEST_MESSAGE,
  ONE_ITEM_MESSAGE,
  ONLY_PENDING_CANCEL_MESSAGE,
} from './booking-requests.logic.js';
import { BookingRequestDto, BookingRequestListDto } from './dto/booking-request-response.dto.js';
import {
  CreateBookingRequestDto,
  ListMyBookingRequestsQueryDto,
} from './dto/create-booking-request.dto.js';
import { MeBookingRequestsService } from './me-booking-requests.service.js';

/** M5-04: the signed-in customer's own booking requests. */
@ApiTags('Me')
@Controller('me/booking-requests')
export class MeBookingRequestsController {
  constructor(private readonly requests: MeBookingRequestsService) {}

  @Post()
  @RequirePermission('booking-requests:create:own')
  @ApiOperation({
    operationId: 'createMyBookingRequest',
    summary: 'Ask to book one trip, hotel or vehicle',
  })
  @ApiCreatedResponse({ type: BookingRequestDto })
  @ApiBadRequestResponse({ description: `${ONE_ITEM_MESSAGE}, or a wrong date or people count` })
  @ApiNotFoundResponse({ description: 'Trip, hotel or vehicle not found (or not published)' })
  @ApiConflictResponse({ description: DUPLICATE_REQUEST_MESSAGE })
  @ApiTooManyRequestsResponse({ description: 'More than 10 requests in 24 hours' })
  create(
    @CurrentUser() user: SessionUser,
    @Body() dto: CreateBookingRequestDto,
  ): Promise<BookingRequestDto> {
    return this.requests.create(user.id, dto);
  }

  @Get()
  @RequirePermission('booking-requests:read:own')
  @ApiOperation({ operationId: 'listMyBookingRequests', summary: 'My booking requests' })
  @ApiOkResponse({ type: BookingRequestListDto })
  @ApiBadRequestResponse({ description: 'Invalid status, page or pageSize' })
  list(
    @CurrentUser() user: SessionUser,
    @Query() query: ListMyBookingRequestsQueryDto,
  ): Promise<BookingRequestListDto> {
    return this.requests.list(user.id, query);
  }

  @Get(':id')
  @RequirePermission('booking-requests:read:own')
  @ApiOperation({ operationId: 'getMyBookingRequest', summary: 'One of my booking requests' })
  @ApiOkResponse({ type: BookingRequestDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: BOOKING_REQUEST_NOT_FOUND_MESSAGE })
  getOne(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<BookingRequestDto> {
    return this.requests.findOne(user.id, id);
  }

  @Patch(':id/cancel')
  @RequirePermission('booking-requests:update:own')
  @ApiOperation({ operationId: 'cancelMyBookingRequest', summary: 'Cancel my pending request' })
  @ApiOkResponse({ type: BookingRequestDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: BOOKING_REQUEST_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: ONLY_PENDING_CANCEL_MESSAGE })
  cancel(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<BookingRequestDto> {
    return this.requests.cancel(user.id, id);
  }
}
