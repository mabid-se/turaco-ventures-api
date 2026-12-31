import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { MediaAdminService } from './media-admin.service.js';
import { MediaFilesService } from './media-files.service.js';
import { MediaSyncService } from './media-sync.service.js';
import { MediaUsesService } from './media-uses.service.js';
import { MediaController } from './media.controller.js';
import { MediaService } from './media.service.js';

/** The gallery of the website's photos and videos (M9-04). */
@Module({
  imports: [AuditModule, AuthModule, UploadsModule],
  controllers: [MediaController],
  providers: [
    MediaService,
    MediaAdminService,
    MediaFilesService,
    MediaSyncService,
    MediaUsesService,
  ],
})
export class MediaModule {}
