import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { AppConfigService } from './app-config.service.js';

describe('AppConfigService', () => {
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
