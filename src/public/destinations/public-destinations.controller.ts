import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { ListPublicDestinationsQueryDto } from './dto/list-public-destinations-query.dto.js';
import {
  PublicDestinationDetailResponseDto,
  PublicDestinationListResponseDto,
} from './dto/public-destination-response.dto.js';
import { PublicDestinationsService } from './public-destinations.service.js';

@ApiTags('Public Destinations')
@Controller('public/destinations')
export class PublicDestinationsController {
  constructor(private readonly publicDestinationsService: PublicDestinationsService) {}

  @Get()
  @ApiOperation({
    operationId: 'listPublicDestinations',
    summary: 'List published destinations (search, region, featured, paginated)',
  })
  @ApiOkResponse({ description: 'Published destinations', type: PublicDestinationListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters (standard error shape)' })
  list(@Query() query: ListPublicDestinationsQueryDto): Promise<PublicDestinationListResponseDto> {
    return this.publicDestinationsService.findAll(query);
  }

  @Get(':slug')
  @ApiOperation({
    operationId: 'getPublicDestinationBySlug',
    summary: 'One published destination with images, attractions and linked hotels',
  })
  @ApiParam({ name: 'slug', example: 'hunza-valley' })
  @ApiOkResponse({
    description: 'Destination detail',
    type: PublicDestinationDetailResponseDto,
  })
  @ApiNotFoundResponse({ description: 'Destination not found (standard error shape)' })
  detail(@Param('slug') slug: string): Promise<PublicDestinationDetailResponseDto> {
    return this.publicDestinationsService.findBySlug(slug);
  }
}
