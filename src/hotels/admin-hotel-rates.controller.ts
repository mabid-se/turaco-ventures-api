import { Body, Controller, Delete, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { CreateHotelRateDto, UpdateHotelRateDto } from './dto/hotel-rate-input.dto.js';
import { AdminHotelRateDto } from './dto/hotel-response.dto.js';
import { HotelRatesService } from './hotel-rates.service.js';
import { RATE_NOT_FOUND_MESSAGE, ROOM_TYPE_NOT_FOUND_MESSAGE } from './hotels.logic.js';

const CLASH = 'A second always-valid rate, or dates that share a day with another rate';

@ApiTags('Admin Hotels')
@Controller('admin')
export class AdminHotelRatesController {
  constructor(private readonly rates: HotelRatesService) {}

  @Post('room-types/:id/rates')
  @RequirePermission('content:create')
  @ApiOperation({ operationId: 'createHotelRate', summary: 'Add a nightly rate to a room type' })
  @ApiCreatedResponse({ description: 'The new rate', type: AdminHotelRateDto })
  @ApiBadRequestResponse({ description: 'Invalid price or dates' })
  @ApiNotFoundResponse({ description: ROOM_TYPE_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: CLASH })
  create(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateHotelRateDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelRateDto> {
    return this.rates.createRate(id, dto, actor);
  }

  @Patch('hotel-rates/:id')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'updateHotelRate', summary: 'Change a rate' })
  @ApiOkResponse({ description: 'Updated rate', type: AdminHotelRateDto })
  @ApiBadRequestResponse({ description: 'Invalid price or dates, or an empty body' })
  @ApiNotFoundResponse({ description: RATE_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: CLASH })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateHotelRateDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelRateDto> {
    return this.rates.updateRate(id, dto, actor);
  }

  @Delete('hotel-rates/:id')
  @RequirePermission('content:delete')
  @ApiOperation({ operationId: 'archiveHotelRate', summary: 'Archive a rate' })
  @ApiOkResponse({ description: 'Archived rate', type: AdminHotelRateDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: RATE_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelRateDto> {
    return this.rates.archiveRate(id, actor);
  }
}
