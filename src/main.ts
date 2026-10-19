import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './common/setup-app.js';
import { AppConfigService } from './config/app-config.service.js';

const logger = new Logger('Bootstrap');

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const config = app.get(AppConfigService);

  // Only the environment name and port are logged; never the database URLs.
  logger.log(`Starting in ${config.nodeEnv} mode on port ${config.port}`);

  await app.listen(config.port);
}

try {
  await bootstrap();
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
