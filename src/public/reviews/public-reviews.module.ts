import { Module } from '@nestjs/common';
import { PublicReviewsController } from './public-reviews.controller.js';
import { PublicReviewsService } from './public-reviews.service.js';

/** Published customer reviews for the website (M5-08). `PrismaService` is global. */
@Module({
  controllers: [PublicReviewsController],
  providers: [PublicReviewsService],
})
export class PublicReviewsModule {}
