import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { SESSION_COOKIE_SCHEME } from '../common/swagger.js';
import {
  PERMISSION_DENIED_MESSAGE,
  PermissionsGuard,
  SIGN_IN_REQUIRED_MESSAGE,
} from './permissions.guard.js';
import { PERMISSION_METADATA_KEY, type PermissionKey } from './permissions.js';

/** The standard error body (requirements section 8), reused by both responses. */
const ERROR_RESPONSE_SCHEMA = {
  type: 'object',
  required: ['statusCode', 'message', 'errors'],
  properties: {
    statusCode: { type: 'integer', example: 403 },
    message: { type: 'string', example: PERMISSION_DENIED_MESSAGE },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          field: { type: 'string', example: 'email' },
          message: { type: 'string', example: 'email must be an email' },
        },
      },
      example: [],
    },
  },
};

/**
 * Puts a permission on a route (or a whole controller) and wires everything the
 * route needs in one line: the metadata the guard reads, the guard itself, and
 * the Swagger cookie security plus 401/403 responses.
 *
 * The key is a `PermissionKey`, so TypeScript rejects a key that is missing from
 * `permissions.ts`.
 */
export function RequirePermission(key: PermissionKey) {
  return applyDecorators(
    SetMetadata(PERMISSION_METADATA_KEY, key),
    UseGuards(PermissionsGuard),
    ApiCookieAuth(SESSION_COOKIE_SCHEME),
    ApiUnauthorizedResponse({
      description: `Not signed in, or the account is deactivated (${SIGN_IN_REQUIRED_MESSAGE})`,
      schema: ERROR_RESPONSE_SCHEMA,
    }),
    ApiForbiddenResponse({
      description: PERMISSION_DENIED_MESSAGE,
      schema: ERROR_RESPONSE_SCHEMA,
    }),
  );
}
