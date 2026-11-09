import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import { AuthService } from '../auth/auth.service.js';
import { mountAuthRoutes } from '../auth/auth.routes.js';
import { AppConfigService } from '../config/app-config.service.js';
import { HttpExceptionFilter } from './errors/http-exception.filter.js';
import { requestIdMiddleware } from './http/request-id.middleware.js';
import { docsRequestLoggingMiddleware } from './logging/docs-request-logging.middleware.js';
import { RequestLoggingInterceptor } from './logging/request-logging.interceptor.js';
import { configureSwagger } from './swagger.js';
import { toFieldErrors } from './validation/validation-errors.js';

/** Every business route lives under this prefix; docs paths stay outside it. */
export const API_PREFIX = 'api/v1';

/**
 * All cross-cutting HTTP setup lives here instead of `main.ts`, so the HTTP
 * tests can boot the exact same pipeline the running app uses.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(AppConfigService);

  // Render terminates TLS at its proxy and forwards the visitor address in
  // X-Forwarded-For. Trust one proxy hop so `req.ip` (throttler and Turnstile)
  // is the visitor, not the proxy.
  const httpInstance = app.getHttpAdapter().getInstance() as {
    set: (setting: string, value: unknown) => void;
  };
  httpInstance.set('trust proxy', 1);

  app.setGlobalPrefix(API_PREFIX);
  app.use(helmet());
  app.use(requestIdMiddleware);
  app.use(docsRequestLoggingMiddleware);
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  mountAuthRoutes(app, app.get(AuthService).auth);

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

  // Helmet's default CSP works for Swagger UI: it loads its scripts as files
  // from the same origin, so no relaxation is needed.
  configureSwagger(app);
}
