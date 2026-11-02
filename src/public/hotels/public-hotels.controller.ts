import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListPublicHotelsQueryDto } from './dto/list-public-hotels-query.dto.js';
import { PublicHotelListResponseDto } from './dto/public-hotel-response.dto.js';
import { PublicHotelsService } from './public-hotels.service.js';

@ApiTags('Public Hotels')
@Controller('public/hotels')
export class PublicHotelsController {
  constructor(private readonly publicHotelsService: PublicHotelsService) {}

  @Get()
  @ApiOperation({
    operationId: 'listPublicHotels',
    summary: 'List published hotels (destination filter, paginated)',
  })
  @ApiOkResponse({ description: 'Published hotels', type: PublicHotelListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters (standard error shape)' })
  list(@Query() query: ListPublicHotelsQueryDto): Promise<PublicHotelListResponseDto> {
    return this.publicHotelsService.findAll(query);
  }
}
