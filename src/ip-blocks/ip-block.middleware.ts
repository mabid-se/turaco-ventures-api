import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { buildErrorBody } from '../common/errors/error-response.js';
import { REFUSAL_REASON_LOCAL } from '../common/turnstile/turnstile-failed.exception.js';
import { BLOCKED_MESSAGE, refusalPath, refusalReasonFor } from './ip-blocks.logic.js';
import type { IpBlocksService } from './ip-blocks.service.js';
import type { RefusalsService } from './refusals.service.js';

const logger = new Logger('RefusedRequests');

/**
 * Runs right after the client-IP middleware, before Better Auth and every
 * route (spec M7-09):
 * - AC-3: a blocked address gets `403` at once, and no other work is done;
 * - AC-1: once any other answer is sent, a refusal (`429`, failed Turnstile)
 *   is recorded, so recording never slows the answer.
 */
export function createIpBlockMiddleware(blocks: IpBlocksService, refusals: RefusalsService) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const block = blocks.findActive(req.ip);
    if (block !== null) {
      blocks.countStopped(block.id);
      res.status(403).json(buildErrorBody({ statusCode: 403, message: BLOCKED_MESSAGE }));
      return;
    }

    res.on('finish', () => {
      const reason = refusalReasonFor({
        status: res.statusCode,
        path: req.originalUrl,
        marked: res.locals[REFUSAL_REASON_LOCAL] as string | undefined,
      });
      if (reason === null) {
        return;
      }
      const refusal = {
        ip: req.ip,
        method: req.method,
        path: refusalPath(req.originalUrl),
        reason,
      };
      refusals.record(refusal).catch((error: unknown) => {
        logger.warn(
          `Refused request not recorded: ${error instanceof Error ? error.message : 'unknown'}`,
        );
      });
    });
    next();
  };
}
