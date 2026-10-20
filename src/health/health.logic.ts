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
