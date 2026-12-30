import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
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
import { CompanyPricesService } from './company-prices.service.js';
import { CreateTripCostDto, ReplaceCompanyPricesDto } from './dto/trip-cost-input.dto.js';
import { CompanyPriceListDto, TripCostDto, TripCostListDto } from './dto/trip-cost-response.dto.js';
import { TripCostsService } from './trip-costs.service.js';

/** The cost routes that start from a trip (M9-01). */
@ApiTags('Admin Trip Costs')
@Controller('admin/trips/:id')
export class TripCostsByTripController {
  constructor(
    private readonly costs: TripCostsService,
    private readonly companyPrices: CompanyPricesService,
  ) {}

  @Get('costs')
  @RequirePermission('trip-costs:read')
  @ApiOperation({
    operationId: 'listTripCosts',
    summary: "A trip's price, its cost versions with results, and other companies' prices",
  })
  @ApiOkResponse({ type: TripCostListDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  list(@Param('id', new ParseUUIDPipe()) id: string): Promise<TripCostListDto> {
    return this.costs.listForTrip(id);
  }

  @Post('costs')
  @RequirePermission('trip-costs:create')
  @ApiOperation({ operationId: 'createTripCost', summary: 'Save a cost version of a trip' })
  @ApiCreatedResponse({ type: TripCostDto })
  @ApiBadRequestResponse({ description: 'A wrong field or a repeated city' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  create(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateTripCostDto,
    @CurrentUser() user: SessionUser,
  ): Promise<TripCostDto> {
    return this.costs.create(id, dto, user);
  }

  @Put('company-prices')
  @RequirePermission('trip-costs:update')
  @ApiOperation({
    operationId: 'replaceTripCompanyPrices',
    summary: "Replace the list of other companies' prices for a trip",
  })
  @ApiOkResponse({ type: CompanyPriceListDto })
  @ApiBadRequestResponse({ description: 'A wrong field or more than 30 companies' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  replaceCompanyPrices(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceCompanyPricesDto,
    @CurrentUser() user: SessionUser,
  ): Promise<CompanyPriceListDto> {
    return this.companyPrices.replace(id, dto, user);
  }
}
