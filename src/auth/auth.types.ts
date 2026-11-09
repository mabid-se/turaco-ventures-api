import type { Role } from './permissions.js';

/**
 * The session user that guards and controllers pass around. It is built from
 * Better Auth's session (`getSession`) and never from a request body or query,
 * so a client cannot choose its own id or role.
 */
export type SessionUser = {
  id: string;
  role: Role;
  email: string;
  name: string;
};
