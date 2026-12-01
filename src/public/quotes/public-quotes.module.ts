import { Module } from '@nestjs/common';
import { PublicQuotesController } from './public-quotes.controller.js';
import { PublicQuotesService } from './public-quotes.service.js';

/** Public read-only quote by share link (M4-06). `PrismaService` is global. */
@Module({
  controllers: [PublicQuotesController],
  providers: [PublicQuotesService],
})
export class PublicQuotesModule {}
