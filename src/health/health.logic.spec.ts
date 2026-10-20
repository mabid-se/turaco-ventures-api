import { buildHealthyHealthResponse } from './health.logic.js';

describe('health logic (pure)', () => {
  it('builds the ok body with the database up and a UTC ISO timestamp', () => {
    const body = buildHealthyHealthResponse(new Date('2026-10-21T09:30:00.000Z'));

    expect(body).toEqual({
      status: 'ok',
      database: 'up',
      timestamp: '2026-10-21T09:30:00.000Z',
    });
  });
});
