import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { AdminReviewsService } from './admin-reviews.service.js';
import {
  AdminReviewDto,
  AdminReviewListDto,
  ListReviewsQueryDto,
  ModerateReviewDto,
} from './dto/admin-review.dto.js';
import { FEATURE_NEEDS_PUBLISHED_MESSAGE } from './review-moderation.logic.js';
import { REVIEW_NOT_FOUND_MESSAGE } from './reviews.logic.js';

/** M5-08: review moderation for staff. */
@ApiTags('Admin Reviews')
@Controller('admin/reviews')
export class AdminReviewsController {
  constructor(private readonly reviews: AdminReviewsService) {}

  @Get()
  @RequirePermission('reviews:read')
  @ApiOperation({ operationId: 'listReviews', summary: 'Reviews, newest first, with filters' })
  @ApiOkResponse({ type: AdminReviewListDto })
  @ApiBadRequestResponse({ description: 'Invalid query parameter' })
  list(@Query() query: ListReviewsQueryDto): Promise<AdminReviewListDto> {
    return this.reviews.list(query);
  }

  @Patch(':id')
  @RequirePermission('reviews:update')
  @ApiOperation({
    operationId: 'moderateReview',
    summary: 'Publish, reject (with a reason) or feature a review',
  })
  @ApiOkResponse({ type: AdminReviewDto })
  @ApiBadRequestResponse({ description: 'Empty body, no rejection reason or a non-UUID id' })
  @ApiNotFoundResponse({ description: REVIEW_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({
    description: `Already in that status, or ${FEATURE_NEEDS_PUBLISHED_MESSAGE}`,
  })
  moderate(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ModerateReviewDto,
    @CurrentUser() user: SessionUser,
  ): Promise<AdminReviewDto> {
    return this.reviews.moderate(id, dto, user);
  }
}
