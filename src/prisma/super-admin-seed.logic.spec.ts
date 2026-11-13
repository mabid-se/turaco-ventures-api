import {
  DEFAULT_SUPER_ADMIN_NAME,
  SUPER_ADMIN_SEED_MESSAGES,
  decideExistingUser,
  readSuperAdminSeedInput,
} from './super-admin-seed.logic.js';

const PASSWORD = 'Password123!';
const EMAIL = 'owner@example.com';

type EnvCase = {
  env: Record<string, string | undefined>;
  message: string;
};

const INVALID_CASES: EnvCase[] = [
  {
    env: { SEED_SUPER_ADMIN_EMAIL: EMAIL },
    message: SUPER_ADMIN_SEED_MESSAGES.halfPair,
  },
  {
    env: { SEED_SUPER_ADMIN_PASSWORD: PASSWORD },
    message: SUPER_ADMIN_SEED_MESSAGES.halfPair,
  },
  {
    env: { SEED_SUPER_ADMIN_EMAIL: 'owner', SEED_SUPER_ADMIN_PASSWORD: PASSWORD },
    message: SUPER_ADMIN_SEED_MESSAGES.email,
  },
  {
    env: { SEED_SUPER_ADMIN_EMAIL: 'own er@example.com', SEED_SUPER_ADMIN_PASSWORD: PASSWORD },
    message: SUPER_ADMIN_SEED_MESSAGES.email,
  },
  {
    env: { SEED_SUPER_ADMIN_EMAIL: EMAIL, SEED_SUPER_ADMIN_PASSWORD: 'short' },
    message: SUPER_ADMIN_SEED_MESSAGES.password,
  },
  {
    env: { SEED_SUPER_ADMIN_EMAIL: EMAIL, SEED_SUPER_ADMIN_PASSWORD: 'a'.repeat(129) },
    message: SUPER_ADMIN_SEED_MESSAGES.password,
  },
  {
    env: {
      SEED_SUPER_ADMIN_EMAIL: EMAIL,
      SEED_SUPER_ADMIN_PASSWORD: PASSWORD,
      SEED_SUPER_ADMIN_NAME: '   ',
    },
    message: SUPER_ADMIN_SEED_MESSAGES.name,
  },
  {
    env: {
      SEED_SUPER_ADMIN_EMAIL: EMAIL,
      SEED_SUPER_ADMIN_PASSWORD: PASSWORD,
      SEED_SUPER_ADMIN_NAME: 'a'.repeat(101),
    },
    message: SUPER_ADMIN_SEED_MESSAGES.name,
  },
];

describe('super admin seed logic', () => {
  it('readSuperAdminSeedInput returns skip when no variable is set', () => {
    expect(readSuperAdminSeedInput({})).toEqual({ kind: 'skip' });
    expect(readSuperAdminSeedInput({ DATABASE_URL: 'postgres://example' })).toEqual({
      kind: 'skip',
    });
  });

  it('readSuperAdminSeedInput trims and lower-cases the email, trims the name and defaults it to Super Admin', () => {
    expect(
      readSuperAdminSeedInput({
        SEED_SUPER_ADMIN_EMAIL: '  Owner@Example.COM ',
        SEED_SUPER_ADMIN_PASSWORD: PASSWORD,
        SEED_SUPER_ADMIN_NAME: '  Ayesha Khan  ',
      }),
    ).toEqual({
      kind: 'input',
      input: { email: EMAIL, name: 'Ayesha Khan', password: PASSWORD },
    });

    expect(
      readSuperAdminSeedInput({
        SEED_SUPER_ADMIN_EMAIL: EMAIL,
        SEED_SUPER_ADMIN_PASSWORD: PASSWORD,
      }),
    ).toEqual({
      kind: 'input',
      input: { email: EMAIL, name: DEFAULT_SUPER_ADMIN_NAME, password: PASSWORD },
    });
  });

  it('readSuperAdminSeedInput refuses half a pair, a bad email, a bad password length and a bad name', () => {
    for (const { env, message } of INVALID_CASES) {
      expect(readSuperAdminSeedInput(env)).toEqual({ kind: 'error', message });
    }
  });

  it('error messages never contain the password', () => {
    const secret = 'secret-password';
    const badName = readSuperAdminSeedInput({
      SEED_SUPER_ADMIN_EMAIL: EMAIL,
      SEED_SUPER_ADMIN_PASSWORD: secret,
      SEED_SUPER_ADMIN_NAME: '   ',
    });
    const badLength = readSuperAdminSeedInput({
      SEED_SUPER_ADMIN_EMAIL: EMAIL,
      SEED_SUPER_ADMIN_PASSWORD: secret.slice(0, 5),
    });

    expect(badName.kind === 'error' ? badName.message : '').not.toContain(secret);
    expect(badLength.kind === 'error' ? badLength.message : '').not.toContain(secret);
  });

  it('decideExistingUser returns unchanged, deactivated or refuse with the role', () => {
    expect(decideExistingUser(null)).toEqual({ kind: 'create' });
    expect(decideExistingUser({ id: 'user-1', role: 'super_admin', isActive: true })).toEqual({
      kind: 'unchanged',
      userId: 'user-1',
    });
    expect(decideExistingUser({ id: 'user-2', role: 'super_admin', isActive: false })).toEqual({
      kind: 'deactivated',
      userId: 'user-2',
    });
    expect(decideExistingUser({ id: 'user-3', role: 'customer', isActive: true })).toEqual({
      kind: 'refuse',
      role: 'customer',
    });
    expect(decideExistingUser({ id: 'user-4', role: 'sales', isActive: true })).toEqual({
      kind: 'refuse',
      role: 'sales',
    });
  });
});
