import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ContentCreatorListResponseDto } from '../common/listing/content-creator.dto.js';
import { CreateHotelDto } from './dto/create-hotel.dto.js';
import { AdminHotelDetailDto, AdminHotelListResponseDto } from './dto/hotel-response.dto.js';
import { ListAdminHotelsQueryDto } from './dto/list-admin-hotels-query.dto.js';
import { UpdateHotelDto } from './dto/update-hotel.dto.js';
import { HOTEL_NOT_FOUND_MESSAGE } from './hotels.logic.js';
import { HotelsService } from './hotels.service.js';

@ApiTags('Admin Hotels')
@Controller('admin/hotels')
export class AdminHotelsController {
  constructor(private readonly hotels: HotelsService) {}

  @Get()
  @RequirePermission('content:read')
  @ApiOperation({ operationId: 'listAdminHotels', summary: 'List and filter hotels' })
  @ApiOkResponse({ description: 'Paged hotels', type: AdminHotelListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  list(@Query() query: ListAdminHotelsQueryDto): Promise<AdminHotelListResponseDto> {
    return this.hotels.findAll(query);
  }

  // Declared before ':id' so "creators" is not read as an id.
  @Get('creators')
  @RequirePermission('content:read')
  @ApiOperation({
    operationId: 'listHotelCreators',
    summary: 'People who added at least one hotel, for the list filter',
  })
  @ApiOkResponse({ description: 'Staff by name', type: ContentCreatorListResponseDto })
  creators(): Promise<ContentCreatorListResponseDto> {
    return this.hotels.listCreators();
  }

  @Get(':id')
  @RequirePermission('content:read')
  @ApiOperation({
    operationId: 'getAdminHotel',
    summary: 'Read one hotel with its images, room types and rates',
  })
  @ApiOkResponse({ description: 'Hotel detail', type: AdminHotelDetailDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: HOTEL_NOT_FOUND_MESSAGE })
  getOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelDetailDto> {
    return this.hotels.findOne(id, actor);
  }

  @Post()
  @RequirePermission('content:create')
  @ApiOperation({ operationId: 'createHotel', summary: 'Create a hotel' })
  @ApiCreatedResponse({ description: 'Created hotel detail', type: AdminHotelDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid fields, destination or vendor' })
  create(
    @Body() dto: CreateHotelDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelDetailDto> {
    return this.hotels.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'updateHotel', summary: 'Update, publish or unpublish a hotel' })
  @ApiOkResponse({ description: 'Updated hotel detail', type: AdminHotelDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid fields or an empty body' })
  @ApiNotFoundResponse({ description: HOTEL_NOT_FOUND_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateHotelDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelDetailDto> {
    return this.hotels.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermission('content:delete')
  @ApiOperation({ operationId: 'archiveHotel', summary: 'Archive a hotel' })
  @ApiOkResponse({ description: 'Archived hotel detail', type: AdminHotelDetailDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: HOTEL_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminHotelDetailDto> {
    return this.hotels.archive(id, actor);
  }
}
