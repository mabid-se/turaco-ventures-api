import { Global, Module } from '@nestjs/common';
import { AppConfigModule } from '../config/config.module.js';
import { PrismaService } from './prisma.service.js';

/**
 * Global so every feature module can inject `PrismaService` without importing
 * this module in each of them (the pattern from the NestJS Prisma recipe).
 * `AppConfigModule` is imported because the connection string comes from the
 * validated configuration.
 */
@Global()
@Module({
  imports: [AppConfigModule],
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
