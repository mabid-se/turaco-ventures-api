/**
 * How long `GET /health` waits for the database before answering 503 (M7-04
 * AC-8). A Neon cold start takes a few seconds, so 10 leaves room for it.
 */
export const HEALTH_PROBE_TIMEOUT_MS = 10_000;

export type HealthResponse = {
  status: 'ok';
  database: 'up';
  timestamp: string;
};

/**
 * Body of a successful health check. Pure: the caller passes in the clock
 * value, so the unit test needs no fake timers.
 */
export function buildHealthyHealthResponse(checkedAt: Date): HealthResponse {
  return {
    status: 'ok',
    database: 'up',
    timestamp: checkedAt.toISOString(),
  };
}
