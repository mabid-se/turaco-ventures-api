import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminReviewsController } from './admin-reviews.controller.js';
import { AdminReviewsService } from './admin-reviews.service.js';
import { MeReviewsController } from './me-reviews.controller.js';
import { MeReviewsService } from './me-reviews.service.js';

/** Customer reviews (M5-07); staff moderation and the public list (M5-08). */
@Module({
  imports: [AuthModule],
  controllers: [MeReviewsController, AdminReviewsController],
  providers: [MeReviewsService, AdminReviewsService],
})
export class ReviewsModule {}
