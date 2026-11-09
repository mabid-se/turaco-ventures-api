import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { Request, Response } from 'express';
import { REQUEST_ID_HEADER } from '../common/http/request-id.logic.js';
import { AuthService } from './auth.service.js';
import type { SessionUser } from './auth.types.js';
import {
  hasPermission,
  isRole,
  PERMISSION_METADATA_KEY,
  type PermissionKey,
} from './permissions.js';

export const SIGN_IN_REQUIRED_MESSAGE = 'Please sign in to continue';
export const DEACTIVATED_MESSAGE = 'Your account is deactivated';
export const PERMISSION_DENIED_MESSAGE = 'You do not have permission to do this';

type AuthenticatedRequest = Request & { user?: SessionUser };

/**
 * The single authorization guard. It reads the Better Auth session on every
 * request (no cookie cache), so deactivating a user takes effect immediately,
 * then checks the permission key that `@RequirePermission()` put on the route.
 *
 * `getSession` failures (for example the database is down) are allowed to
 * bubble up: an outage must never look like "signed out" to the client.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const key = this.readPermissionKey(context);
    if (key === undefined) {
      // The guard is only applied through the decorator; without a key there is
      // nothing to check. The route-audit test catches a forgotten decorator.
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const session = await this.authService.auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });

    if (session === null) {
      throw new UnauthorizedException(SIGN_IN_REQUIRED_MESSAGE);
    }
    if (session.user.isActive === false) {
      throw new UnauthorizedException(DEACTIVATED_MESSAGE);
    }

    const role = session.user.role;
    if (!isRole(role) || !hasPermission(role, key)) {
      this.logDenied(key, role, session.user.id, context);
      throw new ForbiddenException(PERMISSION_DENIED_MESSAGE);
    }

    request.user = {
      id: session.user.id,
      role,
      email: session.user.email,
      name: session.user.name,
    };
    return true;
  }

  private readPermissionKey(context: ExecutionContext): PermissionKey | undefined {
    const fromHandler: unknown = Reflect.getMetadata(PERMISSION_METADATA_KEY, context.getHandler());
    if (typeof fromHandler === 'string') {
      return fromHandler as PermissionKey;
    }
    const fromClass: unknown = Reflect.getMetadata(PERMISSION_METADATA_KEY, context.getClass());
    return typeof fromClass === 'string' ? (fromClass as PermissionKey) : undefined;
  }

  /** One warn line on 403; never an email, name, phone or cookie value. */
  private logDenied(
    key: PermissionKey,
    role: unknown,
    userId: string,
    context: ExecutionContext,
  ): void {
    const response = context.switchToHttp().getResponse<Response>();
    const requestId = String(response.getHeader(REQUEST_ID_HEADER) ?? '-');
    this.logger.warn(
      `Permission denied key=${key} role=${String(role)} userId=${userId} requestId=${requestId}`,
    );
  }
}
