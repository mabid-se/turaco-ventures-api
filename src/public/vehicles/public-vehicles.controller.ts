import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListPublicVehiclesQueryDto } from './dto/list-public-vehicles-query.dto.js';
import { PublicVehicleListResponseDto } from './dto/public-vehicle-response.dto.js';
import { PublicVehiclesService } from './public-vehicles.service.js';

@ApiTags('Public Vehicles')
@Controller('public/vehicles')
export class PublicVehiclesController {
  constructor(private readonly publicVehiclesService: PublicVehiclesService) {}

  @Get()
  @ApiOperation({
    operationId: 'listPublicVehicles',
    summary: 'List published vehicles (type filter, paginated)',
  })
  @ApiOkResponse({ description: 'Published vehicles', type: PublicVehicleListResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters (standard error shape)' })
  list(@Query() query: ListPublicVehiclesQueryDto): Promise<PublicVehicleListResponseDto> {
    return this.publicVehiclesService.findAll(query);
  }
}
