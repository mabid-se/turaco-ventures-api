import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ListPublicTripsQueryDto } from './dto/list-public-trips-query.dto.js';
import {
  PublicTripDetailResponseDto,
  PublicTripListResponseDto,
} from './dto/public-trip-response.dto.js';
import { PublicTripsService } from './public-trips.service.js';

@ApiTags('Public Trips')
@Controller('public/trips')
export class PublicTripsController {
  constructor(private readonly publicTripsService: PublicTripsService) {}

  @Get()
  @ApiOperation({
    operationId: 'listPublicTrips',
    summary: 'List published trips (category, type, destination, featured, paginated)',
  })
  @ApiOkResponse({ description: 'Published trips', type: PublicTripListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters (standard error shape)' })
  list(@Query() query: ListPublicTripsQueryDto): Promise<PublicTripListResponseDto> {
    return this.publicTripsService.findAll(query);
  }

  @Get(':slug')
  @ApiOperation({
    operationId: 'getPublicTripBySlug',
    summary: 'One published trip with images, itinerary, inclusions and future departures',
  })
  @ApiParam({ name: 'slug', example: 'hunza-five-days' })
  @ApiOkResponse({ description: 'Trip detail', type: PublicTripDetailResponseDto })
  @ApiNotFoundResponse({ description: 'Trip not found (standard error shape)' })
  detail(@Param('slug') slug: string): Promise<PublicTripDetailResponseDto> {
    return this.publicTripsService.findBySlug(slug);
  }
}
