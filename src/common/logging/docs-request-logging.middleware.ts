import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { REQUEST_ID_HEADER } from '../http/request-id.logic.js';
import { isSwaggerPage } from '../swagger.js';
import { buildRequestLogEntry, formatRequestLogEntry } from './logging.logic.js';

const logger = new Logger('HTTP');

/**
 * Swagger UI and `/api/docs-json` are registered by `SwaggerModule` straight on
 * Express, so Nest's request-logging interceptor never sees them. This mounts
 * before Swagger and writes the same one-line log entry for the two docs pages
 * (their static asset files are skipped to avoid noise).
 */
export function docsRequestLoggingMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!isSwaggerPage(req.path)) {
    next();
    return;
  }

  const startedAt = Date.now();
  res.on('finish', () => {
    const header = res.getHeader(REQUEST_ID_HEADER);
    const line = formatRequestLogEntry(
      buildRequestLogEntry({
        method: req.method,
        url: req.originalUrl,
        statusCode: res.statusCode,
        requestId: typeof header === 'string' ? header : 'unknown',
        startedAt,
        finishedAt: Date.now(),
      }),
    );
    logger.log(line);
  });

  next();
}
