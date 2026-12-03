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
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { SessionUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { RequirePermission } from '../auth/require-permission.decorator.js';
import { PageQueryDto } from '../common/http/page-query.dto.js';
import {
  CreateReviewDto,
  MyReviewDto,
  MyReviewListDto,
  UpdateReviewDto,
} from './dto/my-review.dto.js';
import { MeReviewsService } from './me-reviews.service.js';
import {
  GENERAL_REVIEWED_MESSAGE,
  PUBLISHED_LOCKED_MESSAGE,
  REVIEW_NOT_FOUND_MESSAGE,
  TRIP_REVIEWED_MESSAGE,
} from './reviews.logic.js';

/** M5-07: the signed-in customer's own reviews. */
@ApiTags('Me')
@Controller('me/reviews')
export class MeReviewsController {
  constructor(private readonly reviews: MeReviewsService) {}

  @Post()
  @RequirePermission('reviews:create:own')
  @ApiOperation({ operationId: 'createMyReview', summary: 'Post a review; staff check it first' })
  @ApiCreatedResponse({ type: MyReviewDto })
  @ApiBadRequestResponse({ description: 'Wrong rating, text length or month' })
  @ApiNotFoundResponse({ description: 'Trip not found (or not published)' })
  @ApiConflictResponse({ description: `${TRIP_REVIEWED_MESSAGE} / ${GENERAL_REVIEWED_MESSAGE}` })
  @ApiTooManyRequestsResponse({ description: 'More than 5 reviews in 24 hours' })
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateReviewDto): Promise<MyReviewDto> {
    return this.reviews.create(user.id, dto);
  }

  @Get()
  @RequirePermission('reviews:read:own')
  @ApiOperation({ operationId: 'listMyReviews', summary: 'My reviews with their status' })
  @ApiOkResponse({ type: MyReviewListDto })
  @ApiBadRequestResponse({ description: 'Invalid page or pageSize' })
  list(@CurrentUser() user: SessionUser, @Query() query: PageQueryDto): Promise<MyReviewListDto> {
    return this.reviews.list(user.id, query);
  }

  @Patch(':id')
  @RequirePermission('reviews:update:own')
  @ApiOperation({
    operationId: 'updateMyReview',
    summary: 'Edit my pending or rejected review; it goes back to pending',
  })
  @ApiOkResponse({ type: MyReviewDto })
  @ApiBadRequestResponse({ description: 'Empty body, a wrong field or a non-UUID id' })
  @ApiNotFoundResponse({ description: REVIEW_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: PUBLISHED_LOCKED_MESSAGE })
  update(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateReviewDto,
  ): Promise<MyReviewDto> {
    return this.reviews.update(user.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('reviews:delete:own')
  @ApiOperation({ operationId: 'deleteMyReview', summary: 'Delete my pending or rejected review' })
  @ApiNoContentResponse({ description: 'Deleted (archived)' })
  @ApiBadRequestResponse({ description: 'A non-UUID id' })
  @ApiNotFoundResponse({ description: REVIEW_NOT_FOUND_MESSAGE })
  @ApiConflictResponse({ description: PUBLISHED_LOCKED_MESSAGE })
  remove(
    @CurrentUser() user: SessionUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    return this.reviews.remove(user.id, id);
  }
}
