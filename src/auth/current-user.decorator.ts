import { createParamDecorator, type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { SessionUser } from './auth.types.js';
import { SIGN_IN_REQUIRED_MESSAGE } from './permissions.guard.js';

/**
 * `@CurrentUser()` returns the session user the guard put on the request. /me
 * routes always use `user.id`; they never read a user id from the client.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionUser => {
    const request = context.switchToHttp().getRequest<Request & { user?: SessionUser }>();
    if (request.user === undefined) {
      throw new UnauthorizedException(SIGN_IN_REQUIRED_MESSAGE);
    }
    return request.user;
  },
);
