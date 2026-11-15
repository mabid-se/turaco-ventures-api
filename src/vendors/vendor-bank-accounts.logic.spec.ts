import {
  BANK_ACCOUNT_DUPLICATE_MESSAGE,
  BANK_ACCOUNT_UNKNOWN_MESSAGE,
  MAX_BANK_ACCOUNTS,
  buildBankAccountWriteData,
  cleanAccountNumber,
  planBankAccountReplace,
  type VendorBankAccountWriteData,
} from './vendor-bank-accounts.logic.js';

/**
 * The bank account rules from the approved M3-01b spec. Every value goes in as
 * the request sent it, and the tests read the flat field errors the API returns.
 */

type WriteResult = ReturnType<typeof buildBankAccountWriteData>;
type PlanResult = ReturnType<typeof planBankAccountReplace>;

/** The accepted rows, or a clear failure when the list should have been refused. */
function accepted(result: WriteResult): VendorBankAccountWriteData[] {
  if (!result.ok) {
    throw new Error(`Expected the list to be accepted, got ${JSON.stringify(result.issues)}`);
  }
  return result.data;
}

/** The flat field errors, or a clear failure when the list should have been accepted. */
function refused(result: WriteResult): Array<{ field: string; message: string }> {
  if (result.ok) {
    throw new Error('Expected the list to be refused');
  }
  return result.issues;
}

function issueFields(result: WriteResult): string[] {
  return refused(result).map((issue) => issue.field);
}

function planned(result: PlanResult): NonNullable<Extract<PlanResult, { ok: true }>['plan']> {
  if (!result.ok) {
    throw new Error(`Expected a plan, got ${JSON.stringify(result.issues)}`);
  }
  return result.plan;
}

function writeData(
  overrides: Partial<VendorBankAccountWriteData> = {},
): VendorBankAccountWriteData {
  return {
    id: null,
    bankName: 'Meezan Bank',
    accountNumber: 'PK36MEZN0001234567890123',
    accountTitle: 'Karim Baig',
    branch: null,
    notes: null,
    ...overrides,
  };
}

const VALID_ROW = {
  bankName: 'Meezan Bank',
  accountNumber: 'PK36 MEZN 0001 2345 6789 0123',
  accountTitle: 'Karim Baig',
  branch: 'Skardu Main',
};

describe('cleanAccountNumber', () => {
  it('removes spaces and dashes and upper-cases the number', () => {
    expect(cleanAccountNumber('PK36 MEZN 0001 2345 6789 0123')).toBe('PK36MEZN0001234567890123');
    expect(cleanAccountNumber('0300 1234567')).toBe('03001234567');
    expect(cleanAccountNumber('  pk36-mezn-0001  ')).toBe('PK36MEZN0001');
    expect(cleanAccountNumber('PK36\tMEZN\n0001')).toBe('PK36MEZN0001');
  });
});

describe('buildBankAccountWriteData', () => {
  it('trims text, cleans numbers and turns empty optional text into null', () => {
    const rows = accepted(
      buildBankAccountWriteData([
        {
          ...VALID_ROW,
          bankName: '  Meezan Bank ',
          accountTitle: ' Karim Baig ',
          branch: '   ',
          notes: '  Use for trips. ',
        },
        {
          bankName: 'JazzCash',
          accountNumber: '0300 1234567',
          accountTitle: 'Karim Baig',
          notes: null,
        },
      ]),
    );

    expect(rows).toEqual([
      {
        id: null,
        bankName: 'Meezan Bank',
        accountNumber: 'PK36MEZN0001234567890123',
        accountTitle: 'Karim Baig',
        branch: null,
        notes: 'Use for trips.',
      },
      {
        id: null,
        bankName: 'JazzCash',
        accountNumber: '03001234567',
        accountTitle: 'Karim Baig',
        branch: null,
        notes: null,
      },
    ]);
  });

  it('accepts an empty list and keeps the order it was sent in', () => {
    expect(accepted(buildBankAccountWriteData([]))).toEqual([]);

    const rows = accepted(
      buildBankAccountWriteData([
        { bankName: 'JazzCash', accountNumber: '03001234567', accountTitle: 'Karim' },
        { bankName: 'Meezan Bank', accountNumber: 'PK36MEZN0001', accountTitle: 'Karim' },
      ]),
    );
    expect(rows.map((row) => row.bankName)).toEqual(['JazzCash', 'Meezan Bank']);
  });

  it('asks for the list itself when it is missing or not an array', () => {
    for (const input of [undefined, null, 'Meezan', {}]) {
      expect(issueFields(buildBankAccountWriteData(input))).toEqual(['bankAccounts']);
    }
  });

  it(`accepts ${String(MAX_BANK_ACCOUNTS)} rows and refuses one more`, () => {
    const rows = Array.from({ length: MAX_BANK_ACCOUNTS }, (_, index) => ({
      ...VALID_ROW,
      accountNumber: `PK36MEZN000${String(index)}`,
    }));
    expect(accepted(buildBankAccountWriteData(rows))).toHaveLength(MAX_BANK_ACCOUNTS);

    const tooMany = [...rows, { ...VALID_ROW, accountNumber: 'PK36MEZN999' }];
    expect(issueFields(buildBankAccountWriteData(tooMany))).toEqual(['bankAccounts']);
  });

  it('requires a bank name, account number and account title', () => {
    const result = buildBankAccountWriteData([
      { bankName: '  ', accountNumber: '', accountTitle: null },
    ]);
    expect(issueFields(result)).toEqual([
      'bankAccounts.0.bankName',
      'bankAccounts.0.accountNumber',
      'bankAccounts.0.accountTitle',
    ]);
  });

  it('refuses text that is too long', () => {
    const result = buildBankAccountWriteData([
      {
        bankName: 'a'.repeat(101),
        accountNumber: 'PK36MEZN0001',
        accountTitle: 'b'.repeat(121),
        branch: 'c'.repeat(101),
        notes: 'd'.repeat(501),
      },
    ]);
    expect(issueFields(result)).toEqual([
      'bankAccounts.0.bankName',
      'bankAccounts.0.accountTitle',
      'bankAccounts.0.branch',
      'bankAccounts.0.notes',
    ]);
  });

  it('refuses an account number that is not 6 to 34 letters or digits after cleaning', () => {
    for (const accountNumber of ['12345', `PK36MEZN${'0'.repeat(27)}`, 'PK36_MEZN', 'PK36 MEZN!']) {
      const result = buildBankAccountWriteData([{ ...VALID_ROW, accountNumber }]);
      expect(issueFields(result)).toEqual(['bankAccounts.0.accountNumber']);
    }

    // The cleaned value decides: six characters is the shortest allowed.
    expect(
      accepted(buildBankAccountWriteData([{ ...VALID_ROW, accountNumber: '123-456' }])),
    ).toHaveLength(1);
  });

  it('finds the same cleaned account number twice in one list', () => {
    const result = buildBankAccountWriteData([
      { ...VALID_ROW, accountNumber: 'PK36 MEZN 0001' },
      { ...VALID_ROW, bankName: 'JazzCash', accountNumber: '03001234567' },
      { ...VALID_ROW, bankName: 'Meezan Bank (again)', accountNumber: 'pk36-mezn-0001' },
    ]);
    expect(refused(result)).toEqual([
      { field: 'bankAccounts.2.accountNumber', message: BANK_ACCOUNT_DUPLICATE_MESSAGE },
    ]);
  });

  it('keeps an id that was sent and leaves it null when it was not', () => {
    const id = '1f0a2a1e-0000-4000-8000-000000000001';
    const rows = accepted(
      buildBankAccountWriteData([
        { ...VALID_ROW, id },
        { ...VALID_ROW, accountNumber: '03001234567' },
      ]),
    );
    expect(rows.map((row) => row.id)).toEqual([id, null]);
  });
});

describe('planBankAccountReplace', () => {
  const A = '1f0a2a1e-0000-4000-8000-00000000000a';
  const B = '1f0a2a1e-0000-4000-8000-00000000000b';

  it('splits the list into update, add and archive with sort order from position', () => {
    const plan = planned(
      planBankAccountReplace(
        [A, B],
        [
          writeData({ id: B, bankName: 'JazzCash', accountNumber: '03001234567' }),
          writeData({ id: null, bankName: 'HBL', accountNumber: 'PK36HBL0001' }),
        ],
      ),
    );

    expect(plan.updates).toEqual([
      {
        id: B,
        sortOrder: 0,
        data: {
          bankName: 'JazzCash',
          accountNumber: '03001234567',
          accountTitle: 'Karim Baig',
          branch: null,
          notes: null,
        },
      },
    ]);
    expect(plan.adds).toEqual([
      {
        sortOrder: 1,
        data: {
          bankName: 'HBL',
          accountNumber: 'PK36HBL0001',
          accountTitle: 'Karim Baig',
          branch: null,
          notes: null,
        },
      },
    ]);
    expect(plan.archiveIds).toEqual([A]);
    expect(plan.counts).toEqual({ updated: 1, added: 1, archived: 1 });
  });

  it('archives every active row when the list is empty', () => {
    const plan = planned(planBankAccountReplace([A, B], []));
    expect(plan.updates).toEqual([]);
    expect(plan.adds).toEqual([]);
    expect(plan.archiveIds).toEqual([A, B]);
    expect(plan.counts).toEqual({ updated: 0, added: 0, archived: 2 });
  });

  it('keeps every sent row in its sent order and archives nothing extra', () => {
    const plan = planned(
      planBankAccountReplace(
        [A, B],
        [writeData({ id: A }), writeData({ id: B, bankName: 'JazzCash' })],
      ),
    );
    expect(plan.updates.map((update) => update.sortOrder)).toEqual([0, 1]);
    expect(plan.archiveIds).toEqual([]);
    expect(plan.counts).toEqual({ updated: 2, added: 0, archived: 0 });
  });

  it('refuses an id that is not an active account of this vendor', () => {
    for (const id of ['1f0a2a1e-0000-4000-8000-0000000000ff', A]) {
      // The second id is the vendor's own but was archived, so it is not in `savedIds`.
      const result = planBankAccountReplace([B], [writeData({ id })]);
      if (result.ok) {
        throw new Error(`Expected the id ${id} to be refused`);
      }
      expect(result.issues).toEqual([
        { field: 'bankAccounts.0.id', message: BANK_ACCOUNT_UNKNOWN_MESSAGE },
      ]);
    }
  });
});
