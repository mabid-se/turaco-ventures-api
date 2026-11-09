import type { NodeEnv } from '../config/config.types.js';

/**
 * Auth API docs are a developer aid, not part of the public production surface.
 * Test mode exposes them so the HTTP tests can verify the real generated schema.
 */
export function shouldExposeAuthDocs(nodeEnv: NodeEnv): boolean {
  return nodeEnv !== 'production';
}
