import { Module } from '@nestjs/common';
import { AppConfigModule } from '../config/config.module.js';
import { NotificationsService } from './notifications.service.js';

/**
 * Sends messages for the rest of the API (spec M7-06): email through Gmail
 * today, WhatsApp later. No routes; other modules import it and call `send`.
 */
@Module({
  imports: [AppConfigModule],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
