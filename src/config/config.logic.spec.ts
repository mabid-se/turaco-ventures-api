import {
  ConfigValidationError,
  DEFAULT_PORT,
  parseEnv,
  resolveConfigMode,
  type AppConfig,
} from './config.logic.js';

const postgresUrl = (database: string, password = 'secretpass'): string =>
  `postgresql://owner:${password}@host-pooler.us-east-2.aws.neon.tech/${database}?sslmode=require`;

const validAuthEnv = (): Record<string, string> => ({
  BETTER_AUTH_SECRET: 'development-secret-at-least-32-characters-long',
  BETTER_AUTH_URL: 'http://localhost:4000',
});

const validDevelopmentEnv = (): Record<string, string> => ({
  NODE_ENV: 'development',
  PORT: '4000',
  DATABASE_URL: postgresUrl('turaco_dev'),
  DIRECT_URL: postgresUrl('turaco_dev'),
  CORS_ORIGINS: 'http://localhost:3000,http://localhost:8000',
  ...validAuthEnv(),
});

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

function parseOrFail(env: Record<string, string | undefined>): AppConfig {
  const error = capture(() => parseEnv(env));
  if (error !== undefined) {
    throw new Error(`Expected parseEnv to succeed but it failed: ${messageOf(error)}`);
  }
  return parseEnv(env);
}

describe('parseEnv (pure env validation)', () => {
  it('validates only the object it is given (no process.env access)', () => {
    const config = parseEnv(validDevelopmentEnv());

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(4000);
    expect(config.DATABASE_URL).toBe(postgresUrl('turaco_dev'));
    expect(config.CORS_ORIGINS).toEqual(['http://localhost:3000', 'http://localhost:8000']);
  });

  it('defaults PORT to 4000 when it is missing', () => {
    const env = validDevelopmentEnv();
    delete env.PORT;

    expect(parseOrFail(env).PORT).toBe(DEFAULT_PORT);
  });

  it('rejects an unknown NODE_ENV and lists the allowed values', () => {
    const error = capture(() => parseEnv({ ...validDevelopmentEnv(), NODE_ENV: 'staging' }));

    expect(error).toBeInstanceOf(ConfigValidationError);
    expect(messageOf(error)).toContain('- NODE_ENV:');
    expect(messageOf(error)).toContain('development');
    expect(messageOf(error)).toContain('production');
  });

  it('rejects a PORT outside the 1..65535 range', () => {
    const tooHigh = capture(() => parseEnv({ ...validDevelopmentEnv(), PORT: '70000' }));
    const notANumber = capture(() => parseEnv({ ...validDevelopmentEnv(), PORT: 'abc' }));

    expect(messageOf(tooHigh)).toContain('- PORT:');
    expect(messageOf(notANumber)).toContain('- PORT:');
  });

  it('requires DATABASE_URL, DIRECT_URL and CORS_ORIGINS in development', () => {
    const error = capture(() => parseEnv({ NODE_ENV: 'development' }));
    const message = messageOf(error);

    expect(error).toBeInstanceOf(ConfigValidationError);
    expect(message).toContain('- DATABASE_URL: required');
    expect(message).toContain('- DIRECT_URL: required');
    expect(message).toContain('- CORS_ORIGINS: required');
  });

  it('requires DATABASE_URL, DIRECT_URL and CORS_ORIGINS in production', () => {
    const error = capture(() => parseEnv({ NODE_ENV: 'production' }));
    const message = messageOf(error);

    expect(message).toContain('- DATABASE_URL: required');
    expect(message).toContain('- DIRECT_URL: required');
    expect(message).toContain('- CORS_ORIGINS: required');
  });

  it('requires TEST_DATABASE_URL in test and allows the other database variables to be absent', () => {
    const config = parseEnv({ NODE_ENV: 'test', TEST_DATABASE_URL: postgresUrl('turaco_test') });

    expect(config.NODE_ENV).toBe('test');
    expect(config.TEST_DATABASE_URL).toBe(postgresUrl('turaco_test'));
    expect(config.DATABASE_URL).toBeUndefined();
    expect(config.CORS_ORIGINS).toEqual([]);
  });

  it('rejects a test environment without TEST_DATABASE_URL', () => {
    const error = capture(() => parseEnv({ NODE_ENV: 'test' }));

    expect(messageOf(error)).toContain('- TEST_DATABASE_URL: required');
  });

  it('rejects TEST_DATABASE_URL when the database name does not end with _test', () => {
    const error = capture(() =>
      parseEnv({ NODE_ENV: 'test', TEST_DATABASE_URL: postgresUrl('turaco_dev') }),
    );

    expect(error).toBeInstanceOf(ConfigValidationError);
    expect(messageOf(error)).toContain('- TEST_DATABASE_URL: database name must end with "_test"');
  });

  it('rejects a TEST_DATABASE_URL that is not a connection string', () => {
    const error = capture(() => parseEnv({ NODE_ENV: 'test', TEST_DATABASE_URL: 'not-a-url' }));

    expect(messageOf(error)).toContain('- TEST_DATABASE_URL: must be a valid connection string');
  });

  it('reads the optional Turnstile secret without requiring it', () => {
    const withoutSecret = parseOrFail(validDevelopmentEnv());
    const withSecret = parseOrFail({
      ...validDevelopmentEnv(),
      TURNSTILE_SECRET_KEY: '  turnstile-secret-value  ',
    });

    expect(withoutSecret.TURNSTILE_SECRET_KEY).toBeUndefined();
    expect(withSecret.TURNSTILE_SECRET_KEY).toBe('turnstile-secret-value');
  });

  it('reads the optional Sentry DSN and release without requiring them (M7-04 AC-1)', () => {
    const without = parseOrFail(validDevelopmentEnv());
    const withBoth = parseOrFail({
      ...validDevelopmentEnv(),
      SENTRY_DSN: '  https://public-key@o123.ingest.sentry.io/456  ',
      RENDER_GIT_COMMIT: ' 5ae178d0 ',
    });

    expect(without.SENTRY_DSN).toBeUndefined();
    expect(without.RENDER_GIT_COMMIT).toBeUndefined();
    expect(withBoth.SENTRY_DSN).toBe('https://public-key@o123.ingest.sentry.io/456');
    expect(withBoth.RENDER_GIT_COMMIT).toBe('5ae178d0');
  });

  it('rejects a SENTRY_DSN that is not an https address without leaking it (M7-04)', () => {
    const error = capture(() =>
      parseEnv({ ...validDevelopmentEnv(), SENTRY_DSN: 'not-a-dsn-value' }),
    );

    expect(error).toBeInstanceOf(ConfigValidationError);
    expect(messageOf(error)).toContain('- SENTRY_DSN: must be an https:// address');
    expect(messageOf(error)).not.toContain('not-a-dsn-value');
  });

  it('reads the Better Auth settings and trims secret values', () => {
    const config = parseOrFail({
      ...validDevelopmentEnv(),
      BETTER_AUTH_SECRET: '  auth-secret-value-that-is-long-enough  ',
      BETTER_AUTH_URL: '  https://api.turaco.pk  ',
    });

    expect(config.BETTER_AUTH_SECRET).toBe('auth-secret-value-that-is-long-enough');
    expect(config.BETTER_AUTH_URL).toBe('https://api.turaco.pk');
  });

  it('requires BETTER_AUTH_SECRET and BETTER_AUTH_URL in development', () => {
    const env = validDevelopmentEnv();
    delete env.BETTER_AUTH_SECRET;
    delete env.BETTER_AUTH_URL;

    const error = capture(() => parseEnv(env));
    const message = messageOf(error);

    expect(error).toBeInstanceOf(ConfigValidationError);
    expect(message).toContain('- BETTER_AUTH_SECRET: required');
    expect(message).toContain('- BETTER_AUTH_URL: required');
  });

  it('rejects a BETTER_AUTH_URL that is not an http(s) URL', () => {
    const error = capture(() =>
      parseEnv({ ...validDevelopmentEnv(), BETTER_AUTH_URL: 'not-a-url' }),
    );

    expect(messageOf(error)).toContain('- BETTER_AUTH_URL: must be a valid http(s) URL');
  });

  it('requires the Gmail and OAuth settings in production', () => {
    const error = capture(() => parseEnv({ ...validDevelopmentEnv(), NODE_ENV: 'production' }));
    const message = messageOf(error);

    expect(message).toContain('- GMAIL_CLIENT_ID: required');
    expect(message).toContain('- GMAIL_CLIENT_SECRET: required');
    expect(message).toContain('- GMAIL_REFRESH_TOKEN: required');
    expect(message).toContain('- EMAIL_FROM: required');
    expect(message).not.toContain('RESEND_API_KEY');
    expect(message).toContain('- GOOGLE_CLIENT_ID: required');
    expect(message).toContain('- GOOGLE_CLIENT_SECRET: required');
    expect(message).toContain('- FACEBOOK_CLIENT_ID: required');
    expect(message).toContain('- FACEBOOK_CLIENT_SECRET: required');
  });

  it('allows the auth settings to be absent in test mode', () => {
    const config = parseEnv({ NODE_ENV: 'test', TEST_DATABASE_URL: postgresUrl('turaco_test') });

    expect(config.BETTER_AUTH_SECRET).toBeUndefined();
    expect(config.BETTER_AUTH_URL).toBeUndefined();
    expect(config.GMAIL_REFRESH_TOKEN).toBeUndefined();
    expect('RESEND_API_KEY' in config).toBe(false);
  });

  it('defaults WEB_URL to http://localhost:3000 outside production', () => {
    expect(parseOrFail(validDevelopmentEnv()).WEB_URL).toBe('http://localhost:3000');
    expect(
      parseEnv({ NODE_ENV: 'test', TEST_DATABASE_URL: postgresUrl('turaco_test') }).WEB_URL,
    ).toBe('http://localhost:3000');
  });

  it('removes a trailing slash from WEB_URL', () => {
    const config = parseOrFail({
      ...validDevelopmentEnv(),
      WEB_URL: '  https://turacoventures.vercel.app/  ',
    });

    expect(config.WEB_URL).toBe('https://turacoventures.vercel.app');
  });

  it('requires WEB_URL in production', () => {
    const error = capture(() =>
      parseEnv({
        ...validDevelopmentEnv(),
        NODE_ENV: 'production',
        GMAIL_CLIENT_ID: 'gmail-client-id',
        GMAIL_CLIENT_SECRET: 'gmail-client-secret',
        GMAIL_REFRESH_TOKEN: 'gmail-refresh-token',
        EMAIL_FROM: 'Turaco Ventures <turacoventures@gmail.com>',
        GOOGLE_CLIENT_ID: 'google-id',
        GOOGLE_CLIENT_SECRET: 'google-secret',
        FACEBOOK_CLIENT_ID: 'facebook-id',
        FACEBOOK_CLIENT_SECRET: 'facebook-secret',
      }),
    );

    expect(messageOf(error)).toContain('- WEB_URL: required');
  });

  it('requires WEB_PROXY_SECRET in production (M2-12 AC-7)', () => {
    const error = capture(() => parseEnv({ ...validDevelopmentEnv(), NODE_ENV: 'production' }));

    expect(messageOf(error)).toContain('- WEB_PROXY_SECRET: required');
  });

  it('rejects a WEB_PROXY_SECRET shorter than 32 characters without leaking it (M2-12 AC-7)', () => {
    const error = capture(() =>
      parseEnv({ ...validDevelopmentEnv(), WEB_PROXY_SECRET: 'short-proxy-secret' }),
    );

    expect(messageOf(error)).toContain('- WEB_PROXY_SECRET: must be at least 32 characters');
    expect(messageOf(error)).not.toContain('short-proxy-secret');
  });

  it('reads WEB_PROXY_SECRET and allows it to be absent outside production (M2-12 AC-7)', () => {
    const secret = 'web-proxy-secret-at-least-32-characters';

    expect(
      parseOrFail({ ...validDevelopmentEnv(), WEB_PROXY_SECRET: ` ${secret} ` }),
    ).toMatchObject({ WEB_PROXY_SECRET: secret });
    expect(parseOrFail(validDevelopmentEnv()).WEB_PROXY_SECRET).toBeUndefined();
    expect(
      parseEnv({ NODE_ENV: 'test', TEST_DATABASE_URL: postgresUrl('turaco_test') })
        .WEB_PROXY_SECRET,
    ).toBeUndefined();
  });

  it('rejects a WEB_URL that is not an http(s) URL', () => {
    const error = capture(() => parseEnv({ ...validDevelopmentEnv(), WEB_URL: 'not-a-url' }));

    expect(messageOf(error)).toContain('- WEB_URL: must be a valid http(s) URL');
  });

  it('parses CORS_ORIGINS as a trimmed comma-separated list', () => {
    const config = parseOrFail({
      ...validDevelopmentEnv(),
      CORS_ORIGINS: ' http://localhost:3000 , https://turaco.pk ',
    });

    expect(config.CORS_ORIGINS).toEqual(['http://localhost:3000', 'https://turaco.pk']);
  });

  it('M7-05 AC-3 refuses a * or http:// origin in production without printing it', () => {
    const message = (origins: string) =>
      messageOf(
        capture(() =>
          parseEnv({ ...validDevelopmentEnv(), NODE_ENV: 'production', CORS_ORIGINS: origins }),
        ),
      );
    const rule = '- CORS_ORIGINS: in production every origin must start with https://';

    expect(message('https://turacoventures.vercel.app,http://not-ours.example')).toContain(rule);
    expect(message('https://turacoventures.vercel.app,http://not-ours.example')).not.toContain(
      'not-ours',
    );
    expect(message('*')).toContain(rule);
    expect(message('https://turacoventures.vercel.app')).not.toContain('CORS_ORIGINS');
  });

  it('M7-05 AC-3 still accepts http://localhost origins outside production', () => {
    expect(parseOrFail(validDevelopmentEnv()).CORS_ORIGINS).toEqual([
      'http://localhost:3000',
      'http://localhost:8000',
    ]);
  });

  it('rejects CORS_ORIGINS with an empty entry', () => {
    const error = capture(() =>
      parseEnv({
        ...validDevelopmentEnv(),
        CORS_ORIGINS: 'http://localhost:3000,,https://turaco.pk',
      }),
    );

    expect(messageOf(error)).toContain(
      '- CORS_ORIGINS: must be a comma-separated list of non-empty origins',
    );
  });

  it('aggregates every invalid variable into one error that never leaks secret values', () => {
    const env = {
      NODE_ENV: 'staging',
      PORT: '99999',
      DATABASE_URL: postgresUrl('turaco_dev', 'supersecret'),
      DIRECT_URL: postgresUrl('turaco_dev', 'supersecret'),
      CORS_ORIGINS: 'http://localhost:3000,,https://turaco.pk',
    };

    const error = capture(() => parseEnv(env));
    const message = messageOf(error);

    expect(error).toBeInstanceOf(ConfigValidationError);
    expect(message).toContain('Invalid environment configuration:');
    expect(message).toContain('- NODE_ENV:');
    expect(message).toContain('- PORT:');
    expect(message).toContain('- CORS_ORIGINS:');
    expect(message).not.toContain('supersecret');
    expect(message).not.toContain('postgresql://');
    expect(message).not.toContain('neon.tech');
  });

  it('in openapi-export mode allows the database and CORS variables to be omitted', () => {
    const config = parseEnv({}, { mode: 'openapi-export' });

    expect(config.NODE_ENV).toBe('development');
    expect(config.PORT).toBe(DEFAULT_PORT);
    expect(config.DATABASE_URL).toBeUndefined();
    expect(config.TEST_DATABASE_URL).toBeUndefined();
    expect(config.CORS_ORIGINS).toEqual([]);
  });

  it('in openapi-export mode still rejects invalid values', () => {
    const error = capture(() => parseEnv({ NODE_ENV: 'nope' }, { mode: 'openapi-export' }));

    expect(error).toBeInstanceOf(ConfigValidationError);
    expect(messageOf(error)).toContain('- NODE_ENV:');
  });

  it('exposes the sanitized error through formatIssues-compatible issues', () => {
    const error = capture(() => parseEnv({ NODE_ENV: 'development' }));

    expect(error).toBeInstanceOf(ConfigValidationError);
    expect((error as ConfigValidationError).issues).toContainEqual({
      name: 'DATABASE_URL',
      reason: 'required',
    });
  });
});

const validStorageEnv = (): Record<string, string> => ({
  STORAGE_ENDPOINT: 'https://account-id.r2.cloudflarestorage.com',
  STORAGE_REGION: 'auto',
  STORAGE_BUCKET: 'turaco-images',
  STORAGE_ACCESS_KEY_ID: 'storage-access-key-id',
  STORAGE_SECRET_ACCESS_KEY: 'storage-secret-access-key-value',
  STORAGE_PUBLIC_URL: 'https://images.turacoventures.pk/',
});

const STORAGE_NAMES = Object.keys(validStorageEnv());

describe('parseEnv storage settings (M3-07 AC-8)', () => {
  it('production needs all storage settings', () => {
    const message = messageOf(
      capture(() => parseEnv({ ...validDevelopmentEnv(), NODE_ENV: 'production' })),
    );

    for (const name of STORAGE_NAMES) {
      expect(message).toContain(`- ${name}: required`);
    }
  });

  it('allows every storage setting to be absent outside production', () => {
    const config = parseOrFail(validDevelopmentEnv());

    for (const name of STORAGE_NAMES) {
      expect(config[name as keyof AppConfig]).toBeUndefined();
    }
  });

  it('reads the storage settings and drops the trailing slash of the public URL', () => {
    const config = parseOrFail({ ...validDevelopmentEnv(), ...validStorageEnv() });

    expect(config).toMatchObject({
      STORAGE_ENDPOINT: 'https://account-id.r2.cloudflarestorage.com',
      STORAGE_REGION: 'auto',
      STORAGE_BUCKET: 'turaco-images',
      STORAGE_ACCESS_KEY_ID: 'storage-access-key-id',
      STORAGE_SECRET_ACCESS_KEY: 'storage-secret-access-key-value',
      STORAGE_PUBLIC_URL: 'https://images.turacoventures.pk',
    });
  });

  it('refuses a partial set of storage settings without leaking the values', () => {
    const env = { ...validDevelopmentEnv(), ...validStorageEnv() };
    delete env.STORAGE_BUCKET;
    delete env.STORAGE_PUBLIC_URL;

    const message = messageOf(capture(() => parseEnv(env)));

    expect(message).toContain('- STORAGE_BUCKET: required (set all six storage settings or none)');
    expect(message).toContain(
      '- STORAGE_PUBLIC_URL: required (set all six storage settings or none)',
    );
    expect(message).not.toContain('storage-secret-access-key-value');
  });

  it('requires https addresses for the storage endpoint and public URL', () => {
    const message = messageOf(
      capture(() =>
        parseEnv({
          ...validDevelopmentEnv(),
          ...validStorageEnv(),
          STORAGE_ENDPOINT: 'http://account-id.r2.cloudflarestorage.com',
          STORAGE_PUBLIC_URL: 'not a url',
        }),
      ),
    );

    expect(message).toContain('- STORAGE_ENDPOINT: must be a valid https URL');
    expect(message).toContain('- STORAGE_PUBLIC_URL: must be a valid https URL');
  });

  it('does not require storage in openapi-export mode', () => {
    expect(parseEnv({}, { mode: 'openapi-export' }).STORAGE_BUCKET).toBeUndefined();
  });
});

describe('parseEnv private storage settings (M9-11)', () => {
  const PRIVATE = {
    PRIVATE_STORAGE_BUCKET: 'turaco-private',
    PRIVATE_STORAGE_ACCESS_KEY_ID: 'private-key-id',
    PRIVATE_STORAGE_SECRET_ACCESS_KEY: 'private-secret-key-value',
  };

  it('are optional, also in production', () => {
    const message = messageOf(
      capture(() => parseEnv({ ...validDevelopmentEnv(), NODE_ENV: 'production' })),
    );
    expect(message).not.toContain('PRIVATE_STORAGE');
    expect(parseOrFail(validDevelopmentEnv()).PRIVATE_STORAGE_BUCKET).toBeUndefined();
  });

  it('are read as a set of three', () => {
    const env = { ...validDevelopmentEnv(), ...validStorageEnv(), ...PRIVATE };
    expect(parseOrFail(env)).toMatchObject(PRIVATE);

    const message = messageOf(
      capture(() => parseEnv({ ...env, PRIVATE_STORAGE_ACCESS_KEY_ID: '' })),
    );
    expect(message).toContain(
      '- PRIVATE_STORAGE_ACCESS_KEY_ID: required (set all three private storage settings or none)',
    );
    expect(message).not.toContain('private-secret-key-value');
  });

  it('refuse the public photo bucket', () => {
    const env = { ...validDevelopmentEnv(), ...validStorageEnv(), ...PRIVATE };
    const message = messageOf(
      capture(() => parseEnv({ ...env, PRIVATE_STORAGE_BUCKET: 'turaco-images' })),
    );
    expect(message).toContain('- PRIVATE_STORAGE_BUCKET: must not be the public photo bucket');
  });
});

describe('parseEnv receipts storage settings (M9-09 AC-8)', () => {
  const RECEIPTS = {
    RECEIPTS_STORAGE_BUCKET: 'turaco-receipts',
    RECEIPTS_STORAGE_ACCESS_KEY_ID: 'receipts-key-id',
    RECEIPTS_STORAGE_SECRET_ACCESS_KEY: 'receipts-secret-key-value',
  };
  const env = { ...validDevelopmentEnv(), ...validStorageEnv(), ...RECEIPTS };

  it('are optional, also in production', () => {
    const message = messageOf(
      capture(() => parseEnv({ ...validDevelopmentEnv(), NODE_ENV: 'production' })),
    );
    expect(message).not.toContain('RECEIPTS_STORAGE');
    expect(parseOrFail(validDevelopmentEnv()).RECEIPTS_STORAGE_BUCKET).toBeUndefined();
  });

  it('are read as a set of three, and a missing one is named', () => {
    expect(parseOrFail(env)).toMatchObject(RECEIPTS);
    for (const name of Object.keys(RECEIPTS)) {
      const message = messageOf(capture(() => parseEnv({ ...env, [name]: '' })));
      expect(message).toContain(
        `- ${name}: required (set all three receipts storage settings or none)`,
      );
      expect(message).not.toContain('receipts-secret-key-value');
    }
  });

  it('refuse a bucket that is already used for something else', () => {
    const others = {
      PRIVATE_STORAGE_BUCKET: 'turaco-private',
      PRIVATE_STORAGE_ACCESS_KEY_ID: 'a',
      PRIVATE_STORAGE_SECRET_ACCESS_KEY: 'b',
    };
    for (const bucket of ['turaco-images', 'turaco-private']) {
      const message = messageOf(
        capture(() => parseEnv({ ...env, ...others, RECEIPTS_STORAGE_BUCKET: bucket })),
      );
      expect(message).toContain('- RECEIPTS_STORAGE_BUCKET: must be a bucket of its own');
    }
  });
});

describe('resolveConfigMode (explicit OpenAPI export flag)', () => {
  it('selects openapi-export only when the explicit flag is true', () => {
    expect(resolveConfigMode({ OPENAPI_EXPORT: 'true' })).toBe('openapi-export');
    expect(resolveConfigMode({})).toBe('runtime');
    expect(resolveConfigMode({ OPENAPI_EXPORT: 'false' })).toBe('runtime');
  });

  it('ignores npm_lifecycle_event so a script name cannot relax validation', () => {
    expect(resolveConfigMode({ npm_lifecycle_event: 'openapi:export' })).toBe('runtime');
  });
});

describe('parseEnv Google Contacts settings (M9-03 AC-10)', () => {
  const CONTACTS = {
    GOOGLE_CONTACTS_CLIENT_ID: 'contacts-id',
    GOOGLE_CONTACTS_CLIENT_SECRET: 'contacts-secret-value',
    GOOGLE_CONTACTS_REFRESH_TOKEN: 'contacts-refresh-value',
  };

  it('are optional, also in production', () => {
    const message = messageOf(
      capture(() => parseEnv({ ...validDevelopmentEnv(), NODE_ENV: 'production' })),
    );
    expect(message).not.toContain('GOOGLE_CONTACTS');
    expect(parseOrFail(validDevelopmentEnv()).GOOGLE_CONTACTS_CLIENT_ID).toBeUndefined();
  });

  it('are read as a set of three, and a missing one is named', () => {
    const env = { ...validDevelopmentEnv(), ...CONTACTS };
    expect(parseOrFail(env)).toMatchObject(CONTACTS);
    for (const name of Object.keys(CONTACTS)) {
      const message = messageOf(capture(() => parseEnv({ ...env, [name]: '' })));
      expect(message).toContain(
        `- ${name}: required (set all three Google Contacts settings or none)`,
      );
      expect(message).not.toMatch(/secret-value|refresh-value/);
    }
  });
});
