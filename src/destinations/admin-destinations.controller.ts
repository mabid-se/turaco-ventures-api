import { Body, Controller, Delete, Get, Patch, Post, Query } from '@nestjs/common';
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
import { ContentCreatorListResponseDto } from '../common/listing/content-creator.dto.js';
import { DESTINATION_NOT_FOUND_MESSAGE } from './destinations.logic.js';
import { DestinationsService } from './destinations.service.js';
import { CreateDestinationDto } from './dto/create-destination.dto.js';
import {
  AdminDestinationDetailDto,
  AdminDestinationListResponseDto,
} from './dto/destination-response.dto.js';
import { ListAdminDestinationsQueryDto } from './dto/list-admin-destinations-query.dto.js';
import { UpdateDestinationDto } from './dto/update-destination.dto.js';

@ApiTags('Admin Destinations')
@Controller('admin/destinations')
export class AdminDestinationsController {
  constructor(private readonly destinations: DestinationsService) {}

  @Get()
  @RequirePermission('content:read')
  @ApiOperation({ operationId: 'listAdminDestinations', summary: 'List and filter destinations' })
  @ApiOkResponse({ description: 'Paged destinations', type: AdminDestinationListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  list(@Query() query: ListAdminDestinationsQueryDto): Promise<AdminDestinationListResponseDto> {
    return this.destinations.findAll(query);
  }

  // Declared before ':id' so "creators" is not read as an id.
  @Get('creators')
  @RequirePermission('content:read')
  @ApiOperation({
    operationId: 'listDestinationCreators',
    summary: 'People who added at least one destination, for the list filter',
  })
  @ApiOkResponse({ description: 'Staff by name', type: ContentCreatorListResponseDto })
  creators(): Promise<ContentCreatorListResponseDto> {
    return this.destinations.listCreators();
  }

  @Get(':id')
  @RequirePermission('content:read')
  @ApiOperation({
    operationId: 'getAdminDestination',
    summary: 'Read one destination and its content',
  })
  @ApiOkResponse({ description: 'Destination detail', type: AdminDestinationDetailDto })
  @ApiNotFoundResponse({ description: DESTINATION_NOT_FOUND_MESSAGE })
  getOne(@ItemId('destination') id: string): Promise<AdminDestinationDetailDto> {
    return this.destinations.findOne(id);
  }

  @Post()
  @RequirePermission('content:create')
  @ApiOperation({ operationId: 'createDestination', summary: 'Create a destination' })
  @ApiCreatedResponse({
    description: 'Created destination detail',
    type: AdminDestinationDetailDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid destination fields' })
  @ApiConflictResponse({ description: 'The slug is already used' })
  create(
    @Body() dto: CreateDestinationDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminDestinationDetailDto> {
    return this.destinations.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'updateDestination', summary: 'Update destination fields' })
  @ApiOkResponse({ description: 'Updated destination detail', type: AdminDestinationDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid destination fields or empty body' })
  @ApiConflictResponse({ description: 'The slug is already used' })
  @ApiNotFoundResponse({ description: DESTINATION_NOT_FOUND_MESSAGE })
  update(
    @ItemId('destination') id: string,
    @Body() dto: UpdateDestinationDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminDestinationDetailDto> {
    return this.destinations.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermission('content:delete')
  @ApiOperation({ operationId: 'archiveDestination', summary: 'Archive a destination' })
  @ApiOkResponse({ description: 'Archived destination detail', type: AdminDestinationDetailDto })
  @ApiNotFoundResponse({ description: DESTINATION_NOT_FOUND_MESSAGE })
  archive(
    @ItemId('destination') id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminDestinationDetailDto> {
    return this.destinations.archive(id, actor);
  }
}
