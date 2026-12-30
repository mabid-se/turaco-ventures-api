import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { ContactMatchesService } from './contact-matches.service.js';
import { GoogleContactsController } from './google-contacts.controller.js';
import { GoogleContactsService } from './google-contacts.service.js';

/** M9-03: add a lead to the company's Google Contacts and show its card. */
@Module({
  imports: [AuthModule, AppConfigModule],
  controllers: [GoogleContactsController],
  providers: [GoogleContactsService, ContactMatchesService],
})
export class GoogleContactsModule {}
