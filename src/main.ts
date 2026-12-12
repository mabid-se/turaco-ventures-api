import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './common/setup-app.js';
import { AppConfigService } from './config/app-config.service.js';
import { startErrorReporting } from './monitoring/error-reporting.js';
import { reportingStatusMessage, resolveReportingSettings } from './monitoring/monitoring.logic.js';

const logger = new Logger('Bootstrap');

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  const config = app.get(AppConfigService);

  // Error reporting starts once the config is validated (M7-04). Without a
  // SENTRY_DSN it stays off; the DSN itself is never logged.
  const reporting = resolveReportingSettings({
    dsn: config.sentryDsn,
    nodeEnv: config.nodeEnv,
    release: config.release,
  });
  logger.log(reportingStatusMessage(startErrorReporting(reporting)));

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
