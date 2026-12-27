import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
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
import { TripQuotationPlanDto } from '../quotations/dto/quotation-plan.dto.js';
import { CreateDepartureDto, UpdateDepartureDto } from './dto/departure-input.dto.js';
import { ReplaceTripDaysDto } from './dto/replace-trip-days.dto.js';
import { ReplaceTripInclusionsDto } from './dto/replace-trip-inclusions.dto.js';
import {
  AdminDepartureDto,
  TripDayListResponseDto,
  TripInclusionListResponseDto,
} from './dto/trip-content-response.dto.js';
import { DEPARTURE_NOT_FOUND_MESSAGE, SAME_DATE_MESSAGE } from './trip-content.logic.js';
import { TripContentService } from './trip-content.service.js';
import { TripDeparturesService } from './trip-departures.service.js';
import { TripQuotationPlanService } from './trip-quotation-plan.service.js';
import { TRIP_NOT_FOUND_MESSAGE } from './trips.logic.js';

/** A trip's itinerary, inclusions and departures (M3-06). */
@ApiTags('Admin Trips')
@Controller('admin')
export class AdminTripContentController {
  constructor(
    private readonly content: TripContentService,
    private readonly departures: TripDeparturesService,
    private readonly quotationPlans: TripQuotationPlanService,
  ) {}

  @Get('trips/:id/quotation-plan')
  @RequirePermission('quotations:create')
  @ApiOperation({
    operationId: 'getQuotationPlan',
    summary: "A trip's content as plain text, to start a quotation's plan (saves nothing)",
  })
  @ApiOkResponse({ type: TripQuotationPlanDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  findQuotationPlan(@Param('id', new ParseUUIDPipe()) id: string): Promise<TripQuotationPlanDto> {
    return this.quotationPlans.find(id);
  }

  @Put('trips/:id/days')
  @RequirePermission('content:update')
  @ApiOperation({
    operationId: 'replaceTripDays',
    summary: 'Replace the itinerary: ordered days, each with its timed stops',
  })
  @ApiOkResponse({ description: 'The itinerary by day number', type: TripDayListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid day or stop, or not one day per trip day' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  replaceDays(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceTripDaysDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<TripDayListResponseDto> {
    return this.content.replaceDays(id, dto, actor);
  }

  @Put('trips/:id/inclusions')
  @RequirePermission('content:update')
  @ApiOperation({
    operationId: 'replaceTripInclusions',
    summary: 'Replace the included and excluded lines',
  })
  @ApiOkResponse({ description: 'The lines in order', type: TripInclusionListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid line, or the same line twice in one kind' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  replaceInclusions(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceTripInclusionsDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<TripInclusionListResponseDto> {
    return this.content.replaceInclusions(id, dto, actor);
  }

  @Post('trips/:id/departures')
  @RequirePermission('content:create')
  @ApiOperation({ operationId: 'createTripDeparture', summary: 'Add a departure date to a trip' })
  @ApiCreatedResponse({ description: 'The new departure', type: AdminDepartureDto })
  @ApiBadRequestResponse({ description: 'Invalid fields, a past date, seats or a flexible trip' })
  @ApiNotFoundResponse({ description: TRIP_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: SAME_DATE_MESSAGE })
  createDeparture(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateDepartureDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminDepartureDto> {
    return this.departures.createDeparture(id, dto, actor);
  }

  @Patch('departures/:id')
  @RequirePermission('content:update')
  @ApiOperation({
    operationId: 'updateTripDeparture',
    summary: 'Change a departure date, seats, price or status',
  })
  @ApiOkResponse({ description: 'The updated departure', type: AdminDepartureDto })
  @ApiBadRequestResponse({ description: 'Invalid fields, a past date, seats or an empty body' })
  @ApiNotFoundResponse({ description: DEPARTURE_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: SAME_DATE_MESSAGE })
  updateDeparture(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDepartureDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AdminDepartureDto> {
    return this.departures.updateDeparture(id, dto, actor);
  }
}
