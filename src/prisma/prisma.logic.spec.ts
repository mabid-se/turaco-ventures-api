import { PrismaConfigError, resolveDatabaseUrl } from './prisma.logic.js';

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

describe('resolveDatabaseUrl (pure Prisma target resolution)', () => {
  it('uses TEST_DATABASE_URL when NODE_ENV is test', () => {
    const url = resolveDatabaseUrl({
      nodeEnv: 'test',
      databaseUrl: postgresUrl('turaco_dev'),
      testDatabaseUrl: postgresUrl('turaco_test'),
    });

    expect(url).toBe(postgresUrl('turaco_test'));
  });

  it('uses DATABASE_URL outside test mode', () => {
    const url = resolveDatabaseUrl({
      nodeEnv: 'development',
      databaseUrl: postgresUrl('turaco_dev'),
      testDatabaseUrl: postgresUrl('turaco_test'),
    });

    expect(url).toBe(postgresUrl('turaco_dev'));
  });

  it('returns undefined when no database URL is configured (openapi export)', () => {
    const url = resolveDatabaseUrl({ nodeEnv: 'development' });

    expect(url).toBeUndefined();
  });

  it('refuses test mode without TEST_DATABASE_URL and never prints the value', () => {
    const error = capture(() =>
      resolveDatabaseUrl({ nodeEnv: 'test', databaseUrl: postgresUrl('turaco_dev') }),
    );

    expect(error).toBeInstanceOf(PrismaConfigError);
    expect(messageOf(error)).toContain('TEST_DATABASE_URL');
    expect(messageOf(error)).not.toContain('secretpass');
  });

  it('refuses a test database whose name does not end with _test', () => {
    const error = capture(() =>
      resolveDatabaseUrl({
        nodeEnv: 'test',
        testDatabaseUrl: postgresUrl('turaco_dev', 'topsecret'),
      }),
    );

    expect(error).toBeInstanceOf(PrismaConfigError);
    expect(messageOf(error)).toContain('_test');
    expect(messageOf(error)).not.toContain('topsecret');
  });
});
