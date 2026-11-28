import { buildProfileUpdate, changedProfileFields, signInMethods } from './profile.logic.js';

/** Pakistan "today" for the date-of-birth rule. */
const TODAY = '2026-11-28';

describe('buildProfileUpdate', () => {
  it('trims the name and leaves the phone out when not sent', () => {
    const result = buildProfileUpdate({ name: '  Ayesha Khan  ' }, TODAY);

    expect(result).toEqual({ ok: true, update: { name: 'Ayesha Khan' } });
  });

  it('normalizes countryCode + phoneNumber to E.164', () => {
    const result = buildProfileUpdate({ countryCode: '+92', phoneNumber: '0300 1234567' }, TODAY);

    expect(result).toEqual({ ok: true, update: { phone: '+923001234567' } });
  });

  it('turns phoneNumber null into phone null', () => {
    const result = buildProfileUpdate({ phoneNumber: null }, TODAY);

    expect(result).toEqual({ ok: true, update: { phone: null } });
  });

  it('builds both fields when both are sent', () => {
    const result = buildProfileUpdate(
      {
        name: ' Ayesha Khan ',
        countryCode: '+92',
        phoneNumber: '(0300) 123-4567',
      },
      TODAY,
    );

    expect(result).toEqual({ ok: true, update: { name: 'Ayesha Khan', phone: '+923001234567' } });
  });

  it('refuses an empty update, half a phone pair and a phone normalizePhone refuses', () => {
    const cases: Array<{
      input: Parameters<typeof buildProfileUpdate>[0];
      problem: { field: string; message: string };
    }> = [
      {
        input: {},
        problem: { field: 'name', message: 'Send at least one profile field' },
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
      expect(buildProfileUpdate(input, TODAY)).toEqual({ ok: false, problem });
    }
  });
});

describe('buildProfileUpdate, M2-14 fields', () => {
  it('AC-2 normalizes the second phone, trims the city and keeps the preferred contact', () => {
    const result = buildProfileUpdate(
      {
        secondCountryCode: '+92',
        secondPhoneNumber: '0321 7654321',
        city: '  Lahore ',
        preferredContact: 'whatsapp',
      },
      TODAY,
    );

    expect(result).toEqual({
      ok: true,
      update: { secondPhone: '+923217654321', city: 'Lahore', preferredContact: 'whatsapp' },
    });
  });

  it('AC-3 saves the emergency contact as one unit', () => {
    const result = buildProfileUpdate(
      {
        emergencyContact: { name: ' Usman Khan ', countryCode: '+92', phoneNumber: '0300 1112223' },
      },
      TODAY,
    );

    expect(result).toEqual({
      ok: true,
      update: { emergencyContactName: 'Usman Khan', emergencyContactPhone: '+923001112223' },
    });
  });

  it('AC-4 keeps the date of birth as the same calendar day', () => {
    expect(buildProfileUpdate({ dateOfBirth: '1994-05-12' }, TODAY)).toEqual({
      ok: true,
      update: { dateOfBirth: '1994-05-12' },
    });
    expect(buildProfileUpdate({ dateOfBirth: TODAY }, TODAY)).toEqual({
      ok: true,
      update: { dateOfBirth: TODAY },
    });
  });

  it('AC-5 null clears each new field', () => {
    const result = buildProfileUpdate(
      {
        secondPhoneNumber: null,
        city: null,
        preferredContact: null,
        emergencyContact: null,
        dateOfBirth: null,
      },
      TODAY,
    );

    expect(result).toEqual({
      ok: true,
      update: {
        secondPhone: null,
        city: null,
        preferredContact: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
        dateOfBirth: null,
      },
    });
  });

  it('AC-6 refuses bad second phones, cities, emergency contacts and dates', () => {
    const cases: Array<{
      input: Parameters<typeof buildProfileUpdate>[0];
      problem: { field: string; message: string };
    }> = [
      {
        input: { secondPhoneNumber: '0321 7654321' },
        problem: { field: 'secondCountryCode', message: 'Country code is required' },
      },
      {
        input: { secondCountryCode: '+92' },
        problem: { field: 'secondPhoneNumber', message: 'Phone number is required' },
      },
      {
        input: { secondCountryCode: '+92', secondPhoneNumber: '12' },
        problem: { field: 'secondPhoneNumber', message: 'Phone number is too short' },
      },
      { input: { city: '   ' }, problem: { field: 'city', message: 'City cannot be empty' } },
      {
        input: { city: 'x'.repeat(101) },
        problem: { field: 'city', message: 'City must be at most 100 characters' },
      },
      {
        input: { emergencyContact: { name: ' ', countryCode: '+92', phoneNumber: '0300 1112223' } },
        problem: { field: 'emergencyContact', message: 'Emergency contact name is required' },
      },
      {
        input: {
          emergencyContact: {
            name: 'x'.repeat(101),
            countryCode: '+92',
            phoneNumber: '0300 1112223',
          },
        },
        problem: {
          field: 'emergencyContact',
          message: 'Emergency contact name must be at most 100 characters',
        },
      },
      {
        input: { emergencyContact: { name: 'Usman', countryCode: '', phoneNumber: '' } },
        problem: { field: 'emergencyContact', message: 'Emergency contact phone is required' },
      },
      {
        input: { emergencyContact: { name: 'Usman', countryCode: '+92', phoneNumber: '12' } },
        problem: { field: 'emergencyContact', message: 'Phone number is too short' },
      },
      {
        input: { dateOfBirth: '12-05-1994' },
        problem: { field: 'dateOfBirth', message: 'Date of birth must be a date like 1994-05-12' },
      },
      {
        input: { dateOfBirth: '1994-02-30' },
        problem: { field: 'dateOfBirth', message: 'Date of birth must be a date like 1994-05-12' },
      },
      {
        input: { dateOfBirth: '2026-11-29' },
        problem: { field: 'dateOfBirth', message: 'Date of birth cannot be in the future' },
      },
      {
        input: { dateOfBirth: '1899-12-31' },
        problem: { field: 'dateOfBirth', message: 'Date of birth must be in 1900 or later' },
      },
    ];

    for (const { input, problem } of cases) {
      expect(buildProfileUpdate(input, TODAY)).toEqual({ ok: false, problem });
    }
  });
});

describe('signInMethods', () => {
  it('AC-8 lists email, google and facebook in a fixed order, once each', () => {
    expect(signInMethods(['google', 'credential'])).toEqual(['email', 'google']);
    expect(signInMethods(['facebook', 'google', 'credential', 'google'])).toEqual([
      'email',
      'google',
      'facebook',
    ]);
    expect(signInMethods(['github'])).toEqual([]);
    expect(signInMethods([])).toEqual([]);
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
    expect(
      changedProfileFields({
        secondPhoneNumber: null,
        city: 'Lahore',
        preferredContact: 'call',
        emergencyContact: null,
        dateOfBirth: '1994-05-12',
      }),
    ).toEqual(['secondPhone', 'city', 'preferredContact', 'emergencyContact', 'dateOfBirth']);
  });
});
