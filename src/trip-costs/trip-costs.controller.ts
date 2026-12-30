import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { TRIP_NOT_FOUND_MESSAGE } from '../trips/trips.logic.js';
import {
  PreviewTripCostDto,
  UpdateTripCostDto,
  UseTripCostPriceDto,
} from './dto/trip-cost-input.dto.js';
import {
  TripCostDto,
  TripCostPreviewDto,
  UsedTripCostPriceDto,
} from './dto/trip-cost-response.dto.js';
import {
  NO_SELLING_PRICE_MESSAGE,
  NOT_THIS_VERSION_MESSAGE,
  TRIP_COST_NOT_FOUND_MESSAGE,
} from './trip-costs.logic.js';
import { TripCostsService } from './trip-costs.service.js';

const BAD_COST = 'A wrong field or a repeated city';

/** One cost version, and the preview that saves nothing (M9-01). */
@ApiTags('Admin Trip Costs')
@Controller('admin/trip-costs')
export class TripCostsController {
  constructor(private readonly costs: TripCostsService) {}

  @Post('preview')
  @HttpCode(200)
  @RequirePermission('trip-costs:create')
  @ApiOperation({
    operationId: 'previewTripCost',
    summary: 'Work out a version while it is typed; saves nothing',
  })
  @ApiOkResponse({ type: TripCostPreviewDto })
  @ApiBadRequestResponse({ description: BAD_COST })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  preview(@Body() dto: PreviewTripCostDto): Promise<TripCostPreviewDto> {
    return this.costs.preview(dto);
  }

  @Get(':id')
  @RequirePermission('trip-costs:read')
  @ApiOperation({ operationId: 'getTripCost', summary: 'One cost version with its results' })
  @ApiOkResponse({ type: TripCostDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_COST_NOT_FOUND_MESSAGE })
  getOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<TripCostDto> {
    return this.costs.findOne(id);
  }

  @Patch(':id')
  @RequirePermission('trip-costs:update')
  @ApiOperation({
    operationId: 'updateTripCost',
    summary: 'Change a version; a sent list replaces the whole list',
  })
  @ApiOkResponse({ type: TripCostDto })
  @ApiBadRequestResponse({ description: BAD_COST })
  @ApiNotFoundResponse({ description: TRIP_COST_NOT_FOUND_MESSAGE })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTripCostDto,
    @CurrentUser() user: SessionUser,
  ): Promise<TripCostDto> {
    return this.costs.update(id, dto, user);
  }

  @Post(':id/duplicate')
  @RequirePermission('trip-costs:create')
  @ApiOperation({ operationId: 'duplicateTripCost', summary: 'Copy a version in the same trip' })
  @ApiCreatedResponse({ type: TripCostDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_COST_NOT_FOUND_MESSAGE })
  duplicate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<TripCostDto> {
    return this.costs.duplicate(id, user);
  }

  @Post(':id/use-price')
  @HttpCode(200)
  @RequirePermission('trip-costs:update')
  @ApiOperation({
    operationId: 'useTripCostPrice',
    summary: "Make a city's selling price the trip's price",
  })
  @ApiOkResponse({ type: UsedTripCostPriceDto })
  @ApiBadRequestResponse({
    description: `${NO_SELLING_PRICE_MESSAGE} / ${NOT_THIS_VERSION_MESSAGE}`,
  })
  @ApiNotFoundResponse({ description: TRIP_COST_NOT_FOUND_MESSAGE })
  usePrice(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UseTripCostPriceDto,
    @CurrentUser() user: SessionUser,
  ): Promise<UsedTripCostPriceDto> {
    return this.costs.usePrice(id, dto.cityId, user);
  }

  @Delete(':id')
  @RequirePermission('trip-costs:delete')
  @ApiOperation({ operationId: 'archiveTripCost', summary: 'Archive a version (kept, not shown)' })
  @ApiOkResponse({ type: TripCostDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_COST_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<TripCostDto> {
    return this.costs.archive(id, user);
  }
}
