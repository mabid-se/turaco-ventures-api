import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AppConfigModule } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

/**
 * Global default: 60 requests per minute per IP and per route. Public forms get
 * stricter per-route limits with `@Throttle` in M1.
 */
export const DEFAULT_THROTTLE = { name: 'default', ttl: 60_000, limit: 60 } as const;

@Module({
  imports: [AppConfigModule, PrismaModule, ThrottlerModule.forRoot([DEFAULT_THROTTLE])],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
