import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './config/config.module.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PublicDestinationsModule } from './public/destinations/public-destinations.module.js';
import { PublicTripsModule } from './public/trips/public-trips.module.js';

/**
 * Global default: 60 requests per minute per IP and per route. Public forms get
 * stricter per-route limits with `@Throttle` in M1.
 */
export const DEFAULT_THROTTLE = { name: 'default', ttl: 60_000, limit: 60 } as const;

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    HealthModule,
    PublicDestinationsModule,
    PublicTripsModule,
    ThrottlerModule.forRoot([DEFAULT_THROTTLE]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
