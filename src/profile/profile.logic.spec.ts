import { buildProfileUpdate, changedProfileFields } from './profile.logic.js';

describe('buildProfileUpdate', () => {
  it('trims the name and leaves the phone out when not sent', () => {
    const result = buildProfileUpdate({ name: '  Ayesha Khan  ' });

    expect(result).toEqual({ ok: true, update: { name: 'Ayesha Khan' } });
  });

  it('normalizes countryCode + phoneNumber to E.164', () => {
    const result = buildProfileUpdate({ countryCode: '+92', phoneNumber: '0300 1234567' });

    expect(result).toEqual({ ok: true, update: { phone: '+923001234567' } });
  });

  it('turns phoneNumber null into phone null', () => {
    const result = buildProfileUpdate({ phoneNumber: null });

    expect(result).toEqual({ ok: true, update: { phone: null } });
  });

  it('builds both fields when both are sent', () => {
    const result = buildProfileUpdate({
      name: ' Ayesha Khan ',
      countryCode: '+92',
      phoneNumber: '(0300) 123-4567',
    });

    expect(result).toEqual({ ok: true, update: { name: 'Ayesha Khan', phone: '+923001234567' } });
  });

  it('refuses an empty update, half a phone pair and a phone normalizePhone refuses', () => {
    const cases: Array<{
      input: Parameters<typeof buildProfileUpdate>[0];
      problem: { field: string; message: string };
    }> = [
      {
        input: {},
        problem: { field: 'name', message: 'Send at least one of name or phone' },
      },
      {
        input: { name: '   ' },
        problem: { field: 'name', message: 'Name is required' },
      },
      {
        input: { name: 'x'.repeat(101) },
        problem: { field: 'name', message: 'Name must be at most 100 characters' },
      },
      {
        input: { phoneNumber: '0300 1234567' },
        problem: { field: 'countryCode', message: 'Country code is required' },
      },
      {
        input: { countryCode: '+92' },
        problem: { field: 'phoneNumber', message: 'Phone number is required' },
      },
      {
        input: { countryCode: '+92', phoneNumber: '12' },
        problem: { field: 'phoneNumber', message: 'Phone number is too short' },
      },
      {
        input: { countryCode: '+92', phoneNumber: '123456789012345678' },
        problem: { field: 'phoneNumber', message: 'Phone number is too long' },
      },
      {
        input: { countryCode: '+92', phoneNumber: 'no digits' },
        problem: { field: 'phoneNumber', message: 'Phone number is required' },
      },
    ];

    for (const { input, problem } of cases) {
      expect(buildProfileUpdate(input)).toEqual({ ok: false, problem });
    }
  });
});

describe('changedProfileFields', () => {
  it('lists only name and/or phone', () => {
    expect(changedProfileFields({ name: 'Ayesha' })).toEqual(['name']);
    expect(changedProfileFields({ countryCode: '+92', phoneNumber: '0300 1234567' })).toEqual([
      'phone',
    ]);
    expect(changedProfileFields({ name: 'Ayesha', phoneNumber: '0300 1234567' })).toEqual([
      'name',
      'phone',
    ]);
    expect(changedProfileFields({})).toEqual([]);
  });
});
