import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { AdminUploadsController } from './admin-uploads.controller.js';
import { StorageService } from './storage.service.js';
import { UploadsService } from './uploads.service.js';

/** Upload links for photos; the files go straight from the browser to storage. */
@Module({
  imports: [AppConfigModule, AuthModule],
  controllers: [AdminUploadsController],
  providers: [UploadsService, StorageService],
  exports: [UploadsService],
})
export class UploadsModule {}
