import type { NextFunction, Request, Response } from 'express';
import { REQUEST_ID_HEADER, resolveRequestId } from './request-id.logic.js';

/**
 * Runs first on every request: keeps a safe client-provided id or generates
 * one, then echoes it in the response so the caller can quote it in a bug
 * report. The request logger reads the same header.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const requestId = resolveRequestId(req.headers[REQUEST_ID_HEADER]);
  res.setHeader(REQUEST_ID_HEADER, requestId);
  next();
}
