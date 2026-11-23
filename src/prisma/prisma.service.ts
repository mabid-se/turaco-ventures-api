import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { AppConfigService } from '../config/app-config.service.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { resolveDatabaseUrl, TRANSACTION_LIMITS } from './prisma.logic.js';

/**
 * The app's single database entry point. Prisma 7 talks to Postgres through a
 * driver adapter (`@prisma/adapter-pg`); the connection string comes from
 * validated config, so test runs can only reach the `_test` database.
 *
 * When no URL is configured (the OpenAPI export build) the client is created
 * but never connected, so the export keeps working without a database.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly databaseUrl: string | undefined;

  constructor(config: AppConfigService) {
    const databaseUrl = resolveDatabaseUrl({
      nodeEnv: config.nodeEnv,
      databaseUrl: config.databaseUrl,
      testDatabaseUrl: config.testDatabaseUrl,
    });

    super({
      adapter: new PrismaPg({ connectionString: databaseUrl }),
      transactionOptions: TRANSACTION_LIMITS,
    });
    this.databaseUrl = databaseUrl;
  }

  async onModuleInit(): Promise<void> {
    if (this.databaseUrl === undefined) {
      this.logger.log('No database configured; skipping the connection (OpenAPI export).');
      return;
    }
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
