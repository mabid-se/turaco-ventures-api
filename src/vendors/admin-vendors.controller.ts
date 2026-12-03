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
import { CreateVendorDto } from './dto/create-vendor.dto.js';
import { ListVendorsQueryDto } from './dto/list-vendors-query.dto.js';
import { UpdateVendorDto } from './dto/update-vendor.dto.js';
import { VendorDetailResponseDto, VendorListResponseDto } from './dto/vendor-response.dto.js';
import { VENDOR_NOT_FOUND_MESSAGE } from './vendors.logic.js';
import { VendorsService } from './vendors.service.js';

@ApiTags('Admin Vendors')
@Controller('admin/vendors')
export class AdminVendorsController {
  constructor(private readonly vendorsService: VendorsService) {}

  @Get()
  @RequirePermission('vendors:read')
  @ApiOperation({
    operationId: 'listVendors',
    summary: 'List vendors with type, city, search and archived filters',
  })
  @ApiOkResponse({ description: 'Vendors sorted by name, A to Z', type: VendorListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter (standard error shape)' })
  list(@Query() query: ListVendorsQueryDto): Promise<VendorListResponseDto> {
    return this.vendorsService.findAll(query);
  }

  @Get(':id')
  @RequirePermission('vendors:read')
  @ApiOperation({
    operationId: 'getVendor',
    summary: 'One vendor with its linked hotels and vehicles',
  })
  @ApiOkResponse({ description: 'The vendor', type: VendorDetailResponseDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: VENDOR_NOT_FOUND_MESSAGE })
  getOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<VendorDetailResponseDto> {
    return this.vendorsService.findOne(id);
  }

  @Post()
  @RequirePermission('vendors:create')
  @ApiOperation({ operationId: 'createVendor', summary: 'Add a vendor to the address book' })
  @ApiCreatedResponse({
    description: 'The new vendor, with its TVN- code',
    type: VendorDetailResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Missing name, types or phone, or a bad value' })
  create(
    @Body() dto: CreateVendorDto,
    @CurrentUser() user: SessionUser,
  ): Promise<VendorDetailResponseDto> {
    return this.vendorsService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermission('vendors:update')
  @ApiOperation({ operationId: 'updateVendor', summary: 'Change one or more vendor fields' })
  @ApiOkResponse({ description: 'The updated vendor', type: VendorDetailResponseDto })
  @ApiBadRequestResponse({
    description: 'Empty body, a value that cannot be cleared, or a non-UUID id',
  })
  @ApiNotFoundResponse({ description: VENDOR_NOT_FOUND_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateVendorDto,
    @CurrentUser() user: SessionUser,
  ): Promise<VendorDetailResponseDto> {
    return this.vendorsService.update(id, dto, user);
  }

  @Delete(':id')
  @RequirePermission('vendors:delete')
  @ApiOperation({ operationId: 'archiveVendor', summary: 'Archive a vendor (soft delete)' })
  @ApiOkResponse({
    description: 'The archived vendor, with archivedAt set',
    type: VendorDetailResponseDto,
  })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: VENDOR_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<VendorDetailResponseDto> {
    return this.vendorsService.archive(id, user);
  }
}
