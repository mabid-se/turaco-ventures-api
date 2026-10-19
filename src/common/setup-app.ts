import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import { AppConfigService } from '../config/app-config.service.js';
import { HttpExceptionFilter } from './errors/http-exception.filter.js';
import { requestIdMiddleware } from './http/request-id.middleware.js';
import { RequestLoggingInterceptor } from './logging/request-logging.interceptor.js';
import { toFieldErrors } from './validation/validation-errors.js';

/**
 * All cross-cutting HTTP setup lives here instead of `main.ts`, so the HTTP
 * tests can boot the exact same pipeline the running app uses.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  app.use(helmet());
  app.use(requestIdMiddleware);
  app.enableCors({ origin: config.corsOrigins, credentials: true });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors) =>
        new BadRequestException({ message: 'Validation failed', errors: toFieldErrors(errors) }),
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new RequestLoggingInterceptor());
}
