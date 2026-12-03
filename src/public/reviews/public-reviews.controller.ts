import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListPublicReviewsQueryDto, PublicReviewListDto } from './dto/public-review.dto.js';
import { PublicReviewsService } from './public-reviews.service.js';

@ApiTags('Public Reviews')
@Controller('public/reviews')
export class PublicReviewsController {
  constructor(private readonly reviews: PublicReviewsService) {}

  @Get()
  @ApiOperation({
    operationId: 'listPublicReviews',
    summary: 'Published reviews (trip and featured filters) and a trip average rating',
  })
  @ApiOkResponse({ type: PublicReviewListDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameters (standard error shape)' })
  list(@Query() query: ListPublicReviewsQueryDto): Promise<PublicReviewListDto> {
    return this.reviews.list(query);
  }
}
