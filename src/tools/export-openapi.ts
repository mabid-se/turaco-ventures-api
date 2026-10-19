import { writeFileSync } from 'node:fs';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { buildOpenApiDocument } from '../common/swagger.js';
import { API_PREFIX } from '../common/setup-app.js';
import { OPENAPI_EXPORT_ENV } from '../config/config.logic.js';

const logger = new Logger('OpenApiExport');

/**
 * Writes `openapi.json` for the frontend client generator. The explicit flag
 * (set below, before the app module is loaded) lets config validation run
 * without a database; there is no hidden dependency on a script name.
 */
async function run(): Promise<void> {
  process.env[OPENAPI_EXPORT_ENV] = 'true';
  const { AppModule } = await import('../app.module.js');

  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix(API_PREFIX);
  writeFileSync('openapi.json', `${JSON.stringify(buildOpenApiDocument(app), null, 2)}\n`);
  await app.close();
}

run().catch((error: unknown) => {
  // Never print the environment or a connection string.
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
