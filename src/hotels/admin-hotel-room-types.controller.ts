import { Body, Controller, Delete, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { AdminHotelRoomTypeDto } from './dto/hotel-response.dto.js';
import { UpdateHotelRoomTypeDto } from './dto/room-type-input.dto.js';
import { HotelContentService } from './hotel-content.service.js';
import { ROOM_TYPE_NOT_FOUND_MESSAGE } from './hotels.logic.js';

@ApiTags('Admin Hotels')
@Controller('admin/room-types')
export class AdminHotelRoomTypesController {
  constructor(private readonly content: HotelContentService) {}

  @Patch(':id')
  @RequirePermission('content:update')
  @ApiOperation({
    operationId: 'updateHotelRoomType',
    summary: 'Rename a room type or change its capacity',
  })
  @ApiOkResponse({ description: 'Updated room type', type: AdminHotelRoomTypeDto })
  @ApiBadRequestResponse({ description: 'Invalid fields or an empty body' })
  @ApiNotFoundResponse({ description: ROOM_TYPE_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: 'The hotel already has a room type with this name' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateHotelRoomTypeDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelRoomTypeDto> {
    return this.content.updateRoomType(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermission('content:delete')
  @ApiOperation({
    operationId: 'archiveHotelRoomType',
    summary: 'Archive a room type and its rates',
  })
  @ApiOkResponse({ description: 'Archived room type', type: AdminHotelRoomTypeDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: ROOM_TYPE_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelRoomTypeDto> {
    return this.content.archiveRoomType(id, actor);
  }
}
