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
import { CreateVehicleDto } from './dto/create-vehicle.dto.js';
import { ListAdminVehiclesQueryDto } from './dto/list-admin-vehicles-query.dto.js';
import { ReplaceVehicleImagesDto } from './dto/replace-vehicle-images.dto.js';
import { UpdateVehicleDto } from './dto/update-vehicle.dto.js';
import {
  AdminVehicleDetailDto,
  AdminVehicleListResponseDto,
  VehicleImageListResponseDto,
} from './dto/vehicle-response.dto.js';
import { VehicleImagesService } from './vehicle-images.service.js';
import { VEHICLE_NOT_FOUND_MESSAGE } from './vehicles.logic.js';
import { VehiclesService } from './vehicles.service.js';

@ApiTags('Admin Vehicles')
@Controller('admin/vehicles')
export class AdminVehiclesController {
  constructor(
    private readonly vehicles: VehiclesService,
    private readonly images: VehicleImagesService,
  ) {}

  @Get()
  @RequirePermission('content:read')
  @ApiOperation({ operationId: 'listAdminVehicles', summary: 'List and filter vehicles' })
  @ApiOkResponse({ description: 'Paged vehicles', type: AdminVehicleListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters' })
  list(@Query() query: ListAdminVehiclesQueryDto): Promise<AdminVehicleListResponseDto> {
    return this.vehicles.findAll(query);
  }

  // Declared before ':id' so "creators" is not read as an id.
  @Get('creators')
  @RequirePermission('content:read')
  @ApiOperation({
    operationId: 'listVehicleCreators',
    summary: 'People who added at least one vehicle, for the list filter',
  })
  @ApiOkResponse({ description: 'Staff by name', type: ContentCreatorListResponseDto })
  creators(): Promise<ContentCreatorListResponseDto> {
    return this.vehicles.listCreators();
  }

  @Get(':id')
  @RequirePermission('content:read')
  @ApiOperation({
    operationId: 'getAdminVehicle',
    summary: 'Read one vehicle with images and rates',
  })
  @ApiOkResponse({ description: 'Vehicle detail', type: AdminVehicleDetailDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: VEHICLE_NOT_FOUND_MESSAGE })
  getOne(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminVehicleDetailDto> {
    return this.vehicles.findOne(id, actor);
  }

  @Post()
  @RequirePermission('content:create')
  @ApiOperation({ operationId: 'createVehicle', summary: 'Create a vehicle' })
  @ApiCreatedResponse({ description: 'Created vehicle detail', type: AdminVehicleDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid fields or vendor' })
  create(
    @Body() dto: CreateVehicleDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminVehicleDetailDto> {
    return this.vehicles.create(dto, actor);
  }

  @Patch(':id')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'updateVehicle', summary: 'Update, publish or unpublish a vehicle' })
  @ApiOkResponse({ description: 'Updated vehicle detail', type: AdminVehicleDetailDto })
  @ApiBadRequestResponse({ description: 'Invalid fields or vendor, or an empty body' })
  @ApiNotFoundResponse({ description: VEHICLE_NOT_FOUND_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateVehicleDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminVehicleDetailDto> {
    return this.vehicles.update(id, dto, actor);
  }

  @Delete(':id')
  @RequirePermission('content:delete')
  @ApiOperation({ operationId: 'archiveVehicle', summary: 'Archive a vehicle' })
  @ApiOkResponse({ description: 'Archived vehicle detail', type: AdminVehicleDetailDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: VEHICLE_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminVehicleDetailDto> {
    return this.vehicles.archive(id, actor);
  }

  @Put(':id/images')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'replaceVehicleImages', summary: 'Replace ordered vehicle images' })
  @ApiOkResponse({
    description: 'Active images in their new order',
    type: VehicleImageListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid image list or row' })
  @ApiNotFoundResponse({ description: VEHICLE_NOT_FOUND_MESSAGE })
  replaceImages(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceVehicleImagesDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<VehicleImageListResponseDto> {
    return this.images.replaceImages(id, dto, actor);
  }
}
