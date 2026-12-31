import { Body, Controller, Post, Put } from '@nestjs/common';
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
import { ItemId } from '../common/readable-id/item-id.decorator.js';
import { AdminHotelRoomTypeDto, HotelImageListResponseDto } from './dto/hotel-response.dto.js';
import { ReplaceHotelImagesDto } from './dto/replace-hotel-images.dto.js';
import { CreateHotelRoomTypeDto } from './dto/room-type-input.dto.js';
import { HotelContentService } from './hotel-content.service.js';
import { HOTEL_NOT_FOUND_MESSAGE } from './hotels.logic.js';

@ApiTags('Admin Hotels')
@Controller('admin/hotels/:id')
export class AdminHotelContentController {
  constructor(private readonly content: HotelContentService) {}

  @Put('images')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'replaceHotelImages', summary: 'Replace ordered hotel images' })
  @ApiOkResponse({
    description: 'Active images in their new order',
    type: HotelImageListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid image list or row' })
  @ApiNotFoundResponse({ description: HOTEL_NOT_FOUND_MESSAGE })
  replaceImages(
    @ItemId('hotel') id: string,
    @Body() dto: ReplaceHotelImagesDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<HotelImageListResponseDto> {
    return this.content.replaceImages(id, dto, actor);
  }

  @Post('room-types')
  @RequirePermission('content:create')
  @ApiOperation({ operationId: 'createHotelRoomType', summary: 'Add a room type to a hotel' })
  @ApiCreatedResponse({ description: 'The new room type', type: AdminHotelRoomTypeDto })
  @ApiBadRequestResponse({ description: 'Invalid room type fields' })
  @ApiNotFoundResponse({ description: HOTEL_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: 'The hotel already has a room type with this name' })
  createRoomType(
    @ItemId('hotel') id: string,
    @Body() dto: CreateHotelRoomTypeDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelRoomTypeDto> {
    return this.content.createRoomType(id, dto, actor);
  }
}
