import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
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
import { ContentCreatorListResponseDto } from '../common/listing/content-creator.dto.js';
import { CreateTripDto } from './dto/create-trip.dto.js';
import { ListAdminTripsQueryDto } from './dto/list-admin-trips-query.dto.js';
import { ReplaceTripImagesDto } from './dto/replace-trip-images.dto.js';
import {
  AdminTripDetailDto,
  AdminTripListResponseDto,
  TripImageListResponseDto,
} from './dto/trip-response.dto.js';
import { UpdateTripDto } from './dto/update-trip.dto.js';
import { TripImagesService } from './trip-images.service.js';
import { TRIP_NOT_FOUND_MESSAGE, TRIP_SLUG_CONFLICT_MESSAGE } from './trips.logic.js';
import { TripsService } from './trips.service.js';

@ApiTags('Admin Trips')
@Controller('admin/trips')
export class AdminTripsController {
  constructor(
    private readonly trips: TripsService,
    private readonly images: TripImagesService,
  ) {}

  @Get()
  @RequirePermission('content:read')
  @ApiOperation({ operationId: 'listAdminTrips', summary: 'List and filter trips' })
  @ApiOkResponse({ description: 'Paged trips', type: AdminTripListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  list(@Query() query: ListAdminTripsQueryDto): Promise<AdminTripListResponseDto> {
    return this.trips.findAll(query);
  }

  // Declared before ':id' so "creators" is not read as an id.
  @Get('creators')
  @RequirePermission('content:read')
  @ApiOperation({
    operationId: 'listTripCreators',
    summary: 'People who added at least one trip, for the list filter',
  })
  @ApiOkResponse({ description: 'Staff by name', type: ContentCreatorListResponseDto })
  creators(): Promise<ContentCreatorListResponseDto> {
    return this.trips.listCreators();
  }

  @Get(':id')
  @RequirePermission('content:read')
  @ApiOperation({
    operationId: 'getAdminTrip',
    summary: 'Read one trip with destinations and images',
  })
  @ApiOkResponse({ description: 'Trip detail', type: AdminTripDetailDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  getOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<AdminTripDetailDto> {
    return this.trips.findOne(id);
  }

  @Post()
  @RequirePermission('content:create')
  @ApiOperation({ operationId: 'createTrip', summary: 'Create a trip' })
  @ApiCreatedResponse({ description: 'Created trip detail', type: AdminTripDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid fields, categories, cities or destinations' })
  @ApiConflictResponse({ description: TRIP_SLUG_CONFLICT_MESSAGE })
  create(
    @Body() dto: CreateTripDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminTripDetailDto> {
    return this.trips.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'updateTrip', summary: 'Update, publish or unpublish a trip' })
  @ApiOkResponse({ description: 'Updated trip detail', type: AdminTripDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid fields or destinations, or an empty body' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: TRIP_SLUG_CONFLICT_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTripDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminTripDetailDto> {
    return this.trips.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermission('content:delete')
  @ApiOperation({ operationId: 'archiveTrip', summary: 'Archive a trip' })
  @ApiOkResponse({ description: 'Archived trip detail', type: AdminTripDetailDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminTripDetailDto> {
    return this.trips.archive(id, actor);
  }

  @Put(':id/images')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'replaceTripImages', summary: 'Replace ordered trip images' })
  @ApiOkResponse({
    description: 'Active images in their new order',
    type: TripImageListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid image list or row' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  replaceImages(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceTripImagesDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<TripImageListResponseDto> {
    return this.images.replaceImages(id, dto, actor);
  }
}
