import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { AdminUploadsController } from './admin-uploads.controller.js';
import { PrivateStorageService } from './private-storage.service.js';
import { ReceiptFilesService } from './receipt-files.service.js';
import { ReceiptStorageService } from './receipt-storage.service.js';
import { StorageService } from './storage.service.js';
import { UploadsService } from './uploads.service.js';

/** Upload links for photos; the files go straight from the browser to storage. */
@Module({
  imports: [AppConfigModule, AuthModule],
  controllers: [AdminUploadsController],
  providers: [
    UploadsService,
    StorageService,
    PrivateStorageService,
    ReceiptStorageService,
    ReceiptFilesService,
  ],
  exports: [UploadsService, StorageService, PrivateStorageService, ReceiptFilesService],
})
export class UploadsModule {}
