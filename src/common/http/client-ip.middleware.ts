import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import {
  CLIENT_IP_HEADER,
  FORWARDED_FOR_HEADER,
  PROXY_SECRET_HEADER,
  resolveClientIp,
} from './client-ip.logic.js';

const logger = new Logger('ClientIp');

/**
 * Decides the visitor's address once per request (spec M2-12), before the
 * auth routes and every Nest handler:
 * - `req.ip` becomes that address, so the throttler and Turnstile use it;
 * - `x-turaco-client-ip` is overwritten with it, so Better Auth (sessions and
 *   its rate limiter) reads the same value and a forged one never survives;
 * - the secret header is removed, so no handler or log can see it.
 */
export function createClientIpMiddleware(expectedSecret: string | undefined) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const { ip, secretRejected } = resolveClientIp({
      forwardedFor: req.headers[FORWARDED_FOR_HEADER],
      clientIp: req.headers[CLIENT_IP_HEADER],
      proxySecret: req.headers[PROXY_SECRET_HEADER],
      socketAddress: req.socket.remoteAddress,
      expectedSecret,
    });

    if (secretRejected) {
      logger.warn('Client IP header rejected: wrong proxy secret');
    }

    delete req.headers[PROXY_SECRET_HEADER];
    if (ip === undefined) {
      delete req.headers[CLIENT_IP_HEADER];
    } else {
      req.headers[CLIENT_IP_HEADER] = ip;
    }
    // Express defines `req.ip` as a getter on its prototype; an own property on
    // this request takes its place for everything that runs afterwards.
    Object.defineProperty(req, 'ip', { value: ip, configurable: true, enumerable: true });
    next();
  };
}
