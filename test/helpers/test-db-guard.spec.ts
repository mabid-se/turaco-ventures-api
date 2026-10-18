import { requireTestDatabaseUrl } from './test-db-guard.js';

const postgresUrl = (database: string, password = 'secretpass'): string =>
  `postgresql://owner:${password}@host.us-east-2.aws.neon.tech/${database}?sslmode=require`;

function capture(fn: () => unknown): unknown {
  try {
    fn();
    return undefined;
  } catch (error) {
    return error;
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

describe('requireTestDatabaseUrl (test database safety guard)', () => {
  it('returns TEST_DATABASE_URL when the database name ends with _test', () => {
    const url = requireTestDatabaseUrl({ TEST_DATABASE_URL: postgresUrl('turaco_test') });

    expect(url).toBe(postgresUrl('turaco_test'));
  });

  it('throws when TEST_DATABASE_URL is missing', () => {
    const error = capture(() => requireTestDatabaseUrl({}));

    expect(error).toBeInstanceOf(Error);
    expect(messageOf(error)).toContain('TEST_DATABASE_URL');
  });

  it('throws when the database name does not end with _test', () => {
    const error = capture(() =>
      requireTestDatabaseUrl({ TEST_DATABASE_URL: postgresUrl('turaco_dev', 'topsecret') }),
    );

    expect(messageOf(error)).toContain('_test');
    expect(messageOf(error)).not.toContain('topsecret');
  });

  it('throws when the value is not a postgres connection string', () => {
    const error = capture(() =>
      requireTestDatabaseUrl({ TEST_DATABASE_URL: 'mysql://host/turaco_test' }),
    );

    expect(messageOf(error)).toContain('postgres');
  });

  it('ignores an empty TEST_DATABASE_URL and never prints the value', () => {
    const error = capture(() => requireTestDatabaseUrl({ TEST_DATABASE_URL: '   ' }));

    expect(error).toBeInstanceOf(Error);
    expect(messageOf(error)).toContain('TEST_DATABASE_URL');
  });
});
