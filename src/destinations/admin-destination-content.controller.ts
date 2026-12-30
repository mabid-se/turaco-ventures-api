import { Body, Controller, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { ItemId } from '../common/readable-id/item-id.decorator.js';
import { DestinationContentService } from './destination-content.service.js';
import { DESTINATION_NOT_FOUND_MESSAGE } from './destinations.logic.js';
import {
  AttractionListResponseDto,
  DestinationImageListResponseDto,
} from './dto/destination-response.dto.js';
import { ReplaceDestinationAttractionsDto } from './dto/replace-destination-attractions.dto.js';
import { ReplaceDestinationImagesDto } from './dto/replace-destination-images.dto.js';

@ApiTags('Admin Destinations')
@Controller('admin/destinations/:id')
export class AdminDestinationContentController {
  constructor(private readonly content: DestinationContentService) {}

  @Put('attractions')
  @RequirePermission('content:update')
  @ApiOperation({
    operationId: 'replaceDestinationAttractions',
    summary: 'Replace ordered attractions',
  })
  @ApiOkResponse({
    description: 'Active attractions in their new order',
    type: AttractionListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid attraction list or row' })
  @ApiNotFoundResponse({ description: DESTINATION_NOT_FOUND_MESSAGE })
  replaceAttractions(
    @ItemId('destination') id: string,
    @Body() dto: ReplaceDestinationAttractionsDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<AttractionListResponseDto> {
    return this.content.replaceAttractions(id, dto, actor);
  }

  @Put('images')
  @RequirePermission('content:update')
  @ApiOperation({
    operationId: 'replaceDestinationImages',
    summary: 'Replace ordered destination images',
  })
  @ApiOkResponse({
    description: 'Active images in their new order',
    type: DestinationImageListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid image list or row' })
  @ApiNotFoundResponse({ description: DESTINATION_NOT_FOUND_MESSAGE })
  replaceImages(
    @ItemId('destination') id: string,
    @Body() dto: ReplaceDestinationImagesDto,
    @CurrentUser() actor: SessionUser,
  ): Promise<DestinationImageListResponseDto> {
    return this.content.replaceImages(id, dto, actor);
  }
}
