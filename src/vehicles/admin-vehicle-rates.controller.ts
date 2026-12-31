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
import { ItemId } from '../common/readable-id/item-id.decorator.js';
import { CreateVehicleRateDto, UpdateVehicleRateDto } from './dto/vehicle-rate-input.dto.js';
import { AdminVehicleRateDto } from './dto/vehicle-response.dto.js';
import { VehicleRatesService } from './vehicle-rates.service.js';
import { RATE_NOT_FOUND_MESSAGE, VEHICLE_NOT_FOUND_MESSAGE } from './vehicles.logic.js';

const CLASH = 'A second always-valid rate, or dates that share a day with another rate';

@ApiTags('Admin Vehicles')
@Controller('admin')
export class AdminVehicleRatesController {
  constructor(private readonly rates: VehicleRatesService) {}

  @Post('vehicles/:id/rates')
  @RequirePermission('content:create')
  @ApiOperation({ operationId: 'createVehicleRate', summary: 'Add a day rate to a vehicle' })
  @ApiCreatedResponse({ description: 'The new rate', type: AdminVehicleRateDto })
  @ApiBadRequestResponse({ description: 'Invalid price or dates' })
  @ApiNotFoundResponse({ description: VEHICLE_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: CLASH })
  create(
    @ItemId('vehicle') id: string,
    @Body() dto: CreateVehicleRateDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminVehicleRateDto> {
    return this.rates.createRate(id, dto, actor);
  }

  @Patch('vehicle-rates/:id')
  @RequirePermission('content:update')
  @ApiOperation({ operationId: 'updateVehicleRate', summary: 'Change a vehicle rate' })
  @ApiOkResponse({ description: 'Updated rate', type: AdminVehicleRateDto })
  @ApiBadRequestResponse({ description: 'Invalid price or dates, or an empty body' })
  @ApiNotFoundResponse({ description: RATE_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: CLASH })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateVehicleRateDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminVehicleRateDto> {
    return this.rates.updateRate(id, dto, actor);
  }

  @Delete('vehicle-rates/:id')
  @RequirePermission('content:delete')
  @ApiOperation({ operationId: 'archiveVehicleRate', summary: 'Archive a vehicle rate' })
  @ApiOkResponse({ description: 'Archived rate', type: AdminVehicleRateDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: RATE_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminVehicleRateDto> {
    return this.rates.archiveRate(id, actor);
  }
}
