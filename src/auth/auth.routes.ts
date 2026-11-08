import { Logger, type INestApplication } from '@nestjs/common';
import { toNodeHandler } from 'better-auth/node';
import type { NextFunction, Request, Response } from 'express';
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
      const requestId = String(res.getHeader('x-request-id') ?? '-');
      logger.log(
        `${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - startedAt}ms requestId=${requestId}`,
      );
    });
    next();
  };

  app.use('/api/auth', logRequest, toNodeHandler(auth));
}
