import { STAFF_ROLES } from '../auth/permissions.js';
import {
  E2E_SEED_ACCOUNTS,
  E2E_SEED_MESSAGES,
  decideE2eSeedAccount,
  readE2eSeedInput,
} from './e2e-seed.logic.js';

const TEST_URL = 'postgresql://postgres:postgres@localhost:5432/turaco_e2e_test';
const DEV_URL = 'postgresql://postgres:postgres@localhost:5432/turaco_dev';
const PASSWORD = 'Password123!';

describe('readE2eSeedInput', () => {
  it('AC-1 accepts a _test database and an 8 to 128 character password, used as typed', () => {
    expect(readE2eSeedInput({ E2E_SEED_PASSWORD: ` ${PASSWORD} ` }, TEST_URL)).toEqual({
      kind: 'input',
      password: ` ${PASSWORD} `,
    });
    expect(readE2eSeedInput({ E2E_SEED_PASSWORD: 'x'.repeat(8) }, TEST_URL).kind).toBe('input');
    expect(readE2eSeedInput({ E2E_SEED_PASSWORD: 'x'.repeat(128) }, TEST_URL).kind).toBe('input');
  });

  it.each([
    ['a database not ending in _test', DEV_URL],
    ['a name with _test in the middle', 'postgresql://u:p@localhost:5432/turaco_test_copy'],
    ['a URL that cannot be read', 'not a url'],
    ['no URL at all', undefined],
  ])('AC-2 refuses %s, before reading the password', (_label, url) => {
    expect(readE2eSeedInput({ E2E_SEED_PASSWORD: PASSWORD }, url)).toEqual({
      kind: 'error',
      message: E2E_SEED_MESSAGES.database,
    });
    expect(readE2eSeedInput({}, url)).toEqual({
      kind: 'error',
      message: E2E_SEED_MESSAGES.database,
    });
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['7 characters', 'x'.repeat(7)],
    ['129 characters', 'x'.repeat(129)],
  ])('AC-3 refuses a password that is %s', (_label, password) => {
    expect(readE2eSeedInput({ E2E_SEED_PASSWORD: password }, TEST_URL)).toEqual({
      kind: 'error',
      message: E2E_SEED_MESSAGES.password,
    });
  });

  it('AC-3 the messages never contain the password or the URL', () => {
    for (const message of Object.values(E2E_SEED_MESSAGES)) {
      expect(message).not.toContain(PASSWORD);
      expect(message).not.toContain('postgres');
    }
  });
});

describe('E2E_SEED_ACCOUNTS', () => {
  it('AC-1 holds one account per staff role and one customer, with unique emails', () => {
    const roles = E2E_SEED_ACCOUNTS.map((account) => account.role);
    expect([...roles].sort()).toEqual([...STAFF_ROLES, 'customer'].sort());

    const emails = new Set(E2E_SEED_ACCOUNTS.map((account) => account.email));
    expect(emails.size).toBe(E2E_SEED_ACCOUNTS.length);
  });

  it('AC-1 uses the emails and names fixed in the spec (Q1 A)', () => {
    expect(E2E_SEED_ACCOUNTS).toEqual([
      expect.objectContaining({ role: 'super_admin', email: 'test-super-admin@example.com' }),
      expect.objectContaining({ role: 'admin', email: 'test-admin@example.com' }),
      expect.objectContaining({
        role: 'sales',
        name: 'Bilal Ahmed',
        email: 'test-sales@example.com',
        phone: '+923334445566',
      }),
      expect.objectContaining({
        role: 'operations',
        name: 'Usman Tariq',
        email: 'test-operations@example.com',
      }),
      expect.objectContaining({ role: 'accounts', email: 'test-accounts@example.com' }),
      expect.objectContaining({ role: 'customer', email: 'test-customer@example.com' }),
    ]);
  });
});

describe('decideE2eSeedAccount', () => {
  it('AC-1 creates an account whose email is free', () => {
    expect(decideE2eSeedAccount('test-sales@example.com', 'sales', null)).toEqual({
      kind: 'create',
    });
  });

  it('AC-6 leaves an existing account with the same role unchanged', () => {
    expect(
      decideE2eSeedAccount('test-sales@example.com', 'sales', { id: 'u-1', role: 'sales' }),
    ).toEqual({ kind: 'unchanged', userId: 'u-1' });
  });

  it('AC-7 refuses an email that already belongs to another role', () => {
    expect(
      decideE2eSeedAccount('test-sales@example.com', 'sales', { id: 'u-1', role: 'customer' }),
    ).toEqual({
      kind: 'refuse',
      message:
        'test-sales@example.com already exists with the role customer; ' +
        'the e2e seed never changes a role',
    });
  });
});
