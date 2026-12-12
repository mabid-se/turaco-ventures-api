import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { AppConfigService } from './app-config.service.js';

/**
 * `ConfigService.get` falls back to `process.env` for keys missing from its
 * internal config. CI exports DIRECT_URL and TEST_DATABASE_URL for Prisma and
 * the HTTP tests, so those values would leak into these unit tests. Removing
 * them keeps the assertions about "undefined when not configured" honest.
 */
const AMBIENT_CONFIG_KEYS = [
  'DATABASE_URL',
  'DIRECT_URL',
  'TEST_DATABASE_URL',
  'CORS_ORIGINS',
] as const;

describe('AppConfigService', () => {
  const savedEnv = new Map<string, string | undefined>();

  beforeEach(() => {
    for (const key of AMBIENT_CONFIG_KEYS) {
      savedEnv.set(key, process.env[key]);
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of AMBIENT_CONFIG_KEYS) {
      const value = savedEnv.get(key);
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    savedEnv.clear();
  });

  async function build(values: Record<string, unknown>): Promise<AppConfigService> {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        AppConfigService,
        { provide: ConfigService, useValue: new ConfigService(values) },
      ],
    }).compile();

    return moduleRef.get(AppConfigService);
  }

  it('exposes the validated environment, port and CORS origins', async () => {
    const service = await build({
      NODE_ENV: 'production',
      PORT: 4100,
      CORS_ORIGINS: ['https://turaco.pk'],
    });

    expect(service.nodeEnv).toBe('production');
    expect(service.port).toBe(4100);
    expect(service.corsOrigins).toEqual(['https://turaco.pk']);
    expect(service.isProduction).toBe(true);
  });

  it('exposes the Gmail sender settings (M2-11)', async () => {
    const service = await build({
      NODE_ENV: 'production',
      PORT: 4000,
      GMAIL_CLIENT_ID: 'gmail-client-id',
      GMAIL_CLIENT_SECRET: 'gmail-client-secret',
      GMAIL_REFRESH_TOKEN: 'gmail-refresh-token',
      EMAIL_FROM: 'Turaco Ventures <turacoventures@gmail.com>',
    });

    expect(service.gmailClientId).toBe('gmail-client-id');
    expect(service.gmailClientSecret).toBe('gmail-client-secret');
    expect(service.gmailRefreshToken).toBe('gmail-refresh-token');
    expect(service.emailFrom).toBe('Turaco Ventures <turacoventures@gmail.com>');
  });

  it('exposes the web proxy secret (M2-12)', async () => {
    const secret = 'web-proxy-secret-at-least-32-characters';
    const service = await build({ NODE_ENV: 'production', PORT: 4000, WEB_PROXY_SECRET: secret });

    expect(service.webProxySecret).toBe(secret);
  });

  it('exposes the Sentry DSN and the release (M7-04)', async () => {
    const dsn = 'https://public-key@o123.ingest.sentry.io/456';
    const service = await build({
      NODE_ENV: 'production',
      PORT: 4000,
      SENTRY_DSN: dsn,
      RENDER_GIT_COMMIT: '5ae178d0',
    });

    expect(service.sentryDsn).toBe(dsn);
    expect(service.release).toBe('5ae178d0');
  });

  it('returns database URLs when they are configured and undefined otherwise', async () => {
    const service = await build({
      NODE_ENV: 'test',
      PORT: 4000,
      TEST_DATABASE_URL: 'postgresql://user:pass@host/turaco_test',
    });

    expect(service.testDatabaseUrl).toBe('postgresql://user:pass@host/turaco_test');
    expect(service.databaseUrl).toBeUndefined();
    expect(service.directUrl).toBeUndefined();
    expect(service.corsOrigins).toEqual([]);
    expect(service.isProduction).toBe(false);
  });
});
