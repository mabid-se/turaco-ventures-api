import type { INestApplication } from '@nestjs/common';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request } from 'express';
import helmet from 'helmet';
import { mountAuthRoutes } from '../auth/auth.routes.js';
import { AuthService } from '../auth/auth.service.js';
import { AppConfigService } from '../config/app-config.service.js';
import { createIpBlockMiddleware } from '../ip-blocks/ip-block.middleware.js';
import { IpBlocksService } from '../ip-blocks/ip-blocks.service.js';
import { RefusalsService } from '../ip-blocks/refusals.service.js';
import { HttpExceptionFilter } from './errors/http-exception.filter.js';
import { isLargeJsonRequest, QUOTATION_BODY_LIMIT } from './http/body-limit.logic.js';
import { createClientIpMiddleware } from './http/client-ip.middleware.js';
import { REQUEST_ID_HEADER } from './http/request-id.logic.js';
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

  // Render terminates TLS at its proxy. Trusting one hop keeps `req.protocol`
  // (secure cookies) right. The visitor's address itself is decided by the
  // client-IP middleware below (spec M2-12).
  const httpInstance = app.getHttpAdapter().getInstance() as {
    set: (setting: string, value: unknown) => void;
  };
  httpInstance.set('trust proxy', 1);

  app.setGlobalPrefix(API_PREFIX);
  app.use(helmet());
  app.use(requestIdMiddleware);
  app.use(createClientIpMiddleware(config.webProxySecret));
  // Blocked addresses stop here, before Better Auth and every route (M7-09).
  app.use(createIpBlockMiddleware(app.get(IpBlocksService), app.get(RefusalsService)));
  app.use(docsRequestLoggingMiddleware);
  // `exposedHeaders` lets the website's browser code read the request id, so
  // its own error reports can point at this API's log line (M7-04 AC-6).
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    exposedHeaders: [REQUEST_ID_HEADER],
  });
  mountAuthRoutes(app, app.get(AuthService).auth);
  configureBodyLimits(app as NestExpressApplication);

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

/**
 * Quotations may be up to 1 MB; every other request keeps Express's 100 KB
 * (M9-12). The second line is needed because Nest adds its own JSON parser
 * only when none is set. Runs after the auth routes, which read the raw body.
 */
function configureBodyLimits(app: NestExpressApplication): void {
  app.useBodyParser('json', {
    limit: QUOTATION_BODY_LIMIT,
    type: (req) => isLargeJsonRequest((req as Request).originalUrl, req.headers['content-type']),
  });
  app.useBodyParser('json');
}
