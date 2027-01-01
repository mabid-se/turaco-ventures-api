import {
  groupDatabaseUrl,
  groupDatabaseUrls,
  isLocalDatabase,
  resolveGroupCount,
  resolveTestDatabaseUrl,
} from './test-groups.js';

const LOCAL = 'postgresql://postgres:secretpass@127.0.0.1:5432/turaco_test';
const NEON = 'postgresql://owner:secretpass@host.aws.neon.tech/turaco_test?sslmode=require';

describe('test groups (M9-13)', () => {
  it("AC-3 the project's .env wins over a setting on the computer", () => {
    const other = 'postgresql://postgres:x@127.0.0.1:5432/other_test';

    expect(resolveTestDatabaseUrl({ TEST_DATABASE_URL: LOCAL }, { TEST_DATABASE_URL: other })).toBe(
      LOCAL,
    );
  });

  it.each([{}, { TEST_DATABASE_URL: ' ' }])(
    'AC-3 without the address in .env (CI) the setting is used: %o',
    (file) => {
      expect(resolveTestDatabaseUrl(file, { TEST_DATABASE_URL: LOCAL })).toBe(LOCAL);
    },
  );

  it('AC-4 refuses a name that does not end in _test, and never shows the password', () => {
    const wrong = LOCAL.replace('turaco_test', 'turaco_dev');

    const attempt = () => resolveTestDatabaseUrl({ TEST_DATABASE_URL: wrong }, {});

    expect(attempt).toThrow(/_test/);
    expect(attempt).not.toThrow(/secretpass/);
    expect(() => groupDatabaseUrls(wrong, 4)).toThrow(/_test/);
  });

  it.each(['127.0.0.1', 'localhost', '[::1]'])('knows %s is this computer', (host) => {
    expect(isLocalDatabase(LOCAL.replace('127.0.0.1', host))).toBe(true);
  });

  it('AC-1 runs four groups on this computer', () => {
    expect(resolveGroupCount(undefined, LOCAL)).toBe(4);
    expect(resolveGroupCount('', LOCAL)).toBe(4);
  });

  it('AC-6 runs one group when asked, and always one on Neon', () => {
    expect(resolveGroupCount('1', LOCAL)).toBe(1);
    expect(resolveGroupCount(undefined, NEON)).toBe(1);
    expect(resolveGroupCount('4', NEON)).toBe(1);
  });

  it.each(['0', '9', '2.5', '-1', 'many'])('stops when TEST_GROUPS is %s', (value) => {
    expect(() => resolveGroupCount(value, LOCAL)).toThrow(/TEST_GROUPS.*1 to 8/);
  });

  it('AC-1 names one database for each group and keeps the rest of the address', () => {
    const urls = groupDatabaseUrls(`${LOCAL}?connect_timeout=5`, 4);

    expect(urls.map((url) => new URL(url).pathname)).toEqual([
      '/turaco_1_test',
      '/turaco_2_test',
      '/turaco_3_test',
      '/turaco_4_test',
    ]);
    expect(urls[0]).toBe(`${LOCAL.replace('turaco_test', 'turaco_1_test')}?connect_timeout=5`);
  });

  it('AC-6 one group uses the address as it is', () => {
    expect(groupDatabaseUrls(NEON, 1)).toEqual([NEON]);
  });

  it('gives each worker its own database, and refuses a worker without one', () => {
    const urls = groupDatabaseUrls(LOCAL, 2);

    expect(groupDatabaseUrl(urls, '2')).toBe(urls[1]);
    expect(() => groupDatabaseUrl(urls, '3')).toThrow(/no test database/i);
    expect(() => groupDatabaseUrl(urls, undefined)).toThrow(/no test database/i);
  });
});
