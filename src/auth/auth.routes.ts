import { Logger, type INestApplication } from '@nestjs/common';
import { toNodeHandler } from 'better-auth/node';
import type { NextFunction, Request, Response } from 'express';
import { REQUEST_ID_HEADER } from '../common/http/request-id.logic.js';
import { buildRequestLogEntry, formatRequestLogEntry } from '../common/logging/logging.logic.js';
import type { AuthInstance } from './auth.js';

const logger = new Logger('AuthRoutes');

/**
 * Better Auth is mounted as Express middleware (not a Nest controller) because
 * its routes live at `/api/auth`, while every business route is under
 * `/api/v1`. The logging middleware keeps the one-line-per-request rule for
 * these routes too.
 */
export function mountAuthRoutes(app: INestApplication, auth: AuthInstance): void {
  const logRequest = (req: Request, res: Response, next: NextFunction): void => {
    const startedAt = Date.now();
    res.on('finish', () => {
      // Same line as every other request: no query string, and the password
      // reset token shows as [token] (M7-05 AC-1).
      const entry = buildRequestLogEntry({
        method: req.method,
        url: req.originalUrl,
        statusCode: res.statusCode,
        requestId: String(res.getHeader(REQUEST_ID_HEADER) ?? '-'),
        startedAt,
        finishedAt: Date.now(),
      });
      logger.log(formatRequestLogEntry(entry));
    });
    next();
  };

  app.use('/api/auth', logRequest, toNodeHandler(auth));
}
