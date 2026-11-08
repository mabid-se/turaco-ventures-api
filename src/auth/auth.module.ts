import { Module } from '@nestjs/common';
import { AppConfigModule } from '../config/config.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AuthService } from './auth.service.js';

/**
 * Owns the Better Auth instance. The HTTP handler is mounted by
 * `configureApp()` because these routes sit outside the `/api/v1` prefix.
 */
@Module({
  imports: [AppConfigModule, PrismaModule],
  providers: [AuthService],
  exports: [AuthService],
})
export class AuthModule {}
