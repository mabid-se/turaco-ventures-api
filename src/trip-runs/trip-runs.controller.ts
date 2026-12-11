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
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import {
  CreateTripRunDto,
  ListTripRunsQueryDto,
  ReplaceTripRunStaffDto,
  UpdateTripRunDto,
} from './dto/trip-run-request.dto.js';
import { TripRunDto, TripRunListDto, TripRunStaffOptionsDto } from './dto/trip-run-response.dto.js';
import { TripRunStaffService } from './trip-run-staff.service.js';
import { TRIP_RUN_NOT_FOUND_MESSAGE } from './trip-runs.logic.js';
import { TripRunsService } from './trip-runs.service.js';

/** M6-01: trips that are actually happening. */
@ApiTags('Admin Trip Runs')
@Controller('admin/trip-runs')
export class TripRunsController {
  constructor(
    private readonly tripRuns: TripRunsService,
    private readonly staff: TripRunStaffService,
  ) {}

  @Get()
  @RequirePermission('trip-runs:read')
  @ApiOperation({
    operationId: 'listTripRuns',
    summary: 'Trip runs, latest start date first, with filters and search',
  })
  @ApiOkResponse({ type: TripRunListDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter' })
  list(
    @Query() query: ListTripRunsQueryDto,
    @CurrentUser() user: SessionUser,
  ): Promise<TripRunListDto> {
    return this.tripRuns.list(query, user);
  }

  // Declared before `:id`, or "staff-options" would be read as a run id.
  @Get('staff-options')
  @RequirePermission('trip-runs:read')
  @ApiOperation({
    operationId: 'listTripRunStaffOptions',
    summary: 'M6-01b: the operations people who can be put on a run (every staff role, M6-01c)',
  })
  @ApiOkResponse({ type: TripRunStaffOptionsDto })
  staffOptions(): Promise<TripRunStaffOptionsDto> {
    return this.staff.options();
  }

  @Post()
  @RequirePermission('trip-runs:create')
  @ApiOperation({
    operationId: 'createTripRun',
    summary: 'Create a trip run from scratch, an accepted quotation or a departure',
  })
  @ApiCreatedResponse({ type: TripRunDto })
  @ApiBadRequestResponse({ description: 'A missing field, a reversed date range or both sources' })
  @ApiNotFoundResponse({ description: 'Quotation not found or Departure not found' })
  @ApiConflictResponse({
    description:
      'The quotation is not accepted, the departure is cancelled, or either already has a trip run',
  })
  create(@Body() dto: CreateTripRunDto, @CurrentUser() user: SessionUser): Promise<TripRunDto> {
    return this.tripRuns.create(dto, user);
  }

  @Get(':id')
  @RequirePermission('trip-runs:read')
  @ApiOperation({ operationId: 'getTripRun', summary: 'One trip run' })
  @ApiOkResponse({ type: TripRunDto })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  getOne(@Param('id', new ParseUUIDPipe()) id: string): Promise<TripRunDto> {
    return this.tripRuns.findOne(id);
  }

  @Patch(':id')
  @RequirePermission('trip-runs:update')
  @ApiOperation({ operationId: 'updateTripRun', summary: 'Change the fields or the status' })
  @ApiOkResponse({ type: TripRunDto })
  @ApiBadRequestResponse({ description: 'Empty body, a reversed date range or a non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: 'A trip run that is completed cannot become ongoing' })
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateTripRunDto,
    @CurrentUser() user: SessionUser,
  ): Promise<TripRunDto> {
    return this.tripRuns.update(id, dto, user);
  }

  @Put(':id/staff')
  @RequirePermission('trip-runs:update')
  @ApiOperation({
    operationId: 'replaceTripRunStaff',
    summary: "M6-01b: replace the run's staff list (operations only on runs they are on)",
  })
  @ApiOkResponse({ type: TripRunDto })
  @ApiBadRequestResponse({
    description: 'A bad or repeated id, more than 20, or someone who is not active operations',
  })
  @ApiForbiddenResponse({ description: 'You are not assigned to this trip run' })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  replaceStaff(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReplaceTripRunStaffDto,
    @CurrentUser() user: SessionUser,
  ): Promise<TripRunDto> {
    return this.staff.replace(id, dto, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('trip-runs:delete')
  @ApiOperation({ operationId: 'archiveTripRun', summary: 'Archive a trip run' })
  @ApiNoContentResponse({ description: 'Archived' })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: TRIP_RUN_NOT_FOUND_MESSAGE })
  archive(
    @Param('id', new ParseUUIDPipe()) id: string,
    @CurrentUser() user: SessionUser,
  ): Promise<void> {
    return this.tripRuns.archive(id, user);
  }
}
