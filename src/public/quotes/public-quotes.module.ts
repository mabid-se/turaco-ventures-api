import { Module } from '@nestjs/common';
import { AppConfigModule } from '../../config/config.module.js';
import { PublicQuotesController } from './public-quotes.controller.js';
import { PublicQuotesService } from './public-quotes.service.js';

/** Public read-only quote by share link (M4-06). `PrismaService` is global. */
@Module({
  imports: [AppConfigModule],
  controllers: [PublicQuotesController],
  providers: [PublicQuotesService],
})
export class PublicQuotesModule {}
