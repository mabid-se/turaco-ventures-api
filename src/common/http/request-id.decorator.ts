import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Response } from 'express';
import { REQUEST_ID_HEADER } from '../common/http/request-id.logic.js';

/**
 * The request id M0-04 put on the response, for log lines that must be traced
 * back to their request. Read from the response, the same way the guard does.
 */
export const RequestId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const response = context.switchToHttp().getResponse<Response>();
    return String(response.getHeader(REQUEST_ID_HEADER) ?? '-');
  },
);
