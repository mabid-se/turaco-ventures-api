import {
  readCity,
  readDateOfBirth,
  readEmergencyContact,
  readPreferredContact,
} from './profile-fields.logic.js';
import type { ProfileStep, ProfileUpdate, ProfileUpdateInput } from './profile.logic.js';

/** The M2-14 profile fields, tested on their own (M7-03 AC-4). */

const TODAY = '2026-12-06';

function run(step: ProfileStep, input: ProfileUpdateInput) {
  const update: ProfileUpdate = {};
  const problem = step(input, update, TODAY);
  return { problem, update };
}

describe('readCity', () => {
  it('skips, clears, trims or refuses the city', () => {
    expect(run(readCity, {})).toEqual({ problem: null, update: {} });
    expect(run(readCity, { city: null })).toEqual({ problem: null, update: { city: null } });
    expect(run(readCity, { city: '  Lahore ' })).toEqual({
      problem: null,
      update: { city: 'Lahore' },
    });
    expect(run(readCity, { city: '  ' }).problem).toEqual({
      field: 'city',
      message: 'City cannot be empty',
    });
    expect(run(readCity, { city: 'c'.repeat(101) }).problem).toEqual({
      field: 'city',
      message: 'City must be at most 100 characters',
    });
  });
});

describe('readPreferredContact', () => {
  it('writes the sent value and skips a missing one', () => {
    expect(run(readPreferredContact, { preferredContact: 'call' }).update).toEqual({
      preferredContact: 'call',
    });
    expect(run(readPreferredContact, {}).update).toEqual({});
  });
});

describe('readEmergencyContact', () => {
  const problem = (message: string) => ({ field: 'emergencyContact', message });

  it('saves the name with a normalized phone, and null clears both', () => {
    expect(
      run(readEmergencyContact, {
        emergencyContact: { name: ' Bilal ', countryCode: '+92', phoneNumber: '0300 1234567' },
      }),
    ).toEqual({
      problem: null,
      update: { emergencyContactName: 'Bilal', emergencyContactPhone: '+923001234567' },
    });
    expect(run(readEmergencyContact, { emergencyContact: null }).update).toEqual({
      emergencyContactName: null,
      emergencyContactPhone: null,
    });
    expect(run(readEmergencyContact, {})).toEqual({ problem: null, update: {} });
  });

  it('needs a name of up to 100 characters and a valid phone', () => {
    const phone = { countryCode: '+92', phoneNumber: '0300 1234567' };
    expect(
      run(readEmergencyContact, { emergencyContact: { ...phone, name: ' ' } }).problem,
    ).toEqual(problem('Emergency contact name is required'));
    expect(run(readEmergencyContact, { emergencyContact: { ...phone } }).problem).toEqual(
      problem('Emergency contact name is required'),
    );
    expect(
      run(readEmergencyContact, { emergencyContact: { ...phone, name: 'n'.repeat(101) } }).problem,
    ).toEqual(problem('Emergency contact name must be at most 100 characters'));
    expect(
      run(readEmergencyContact, { emergencyContact: { name: 'Bilal', countryCode: '+92' } })
        .problem,
    ).toEqual(problem('Emergency contact phone is required'));
    expect(
      run(readEmergencyContact, {
        emergencyContact: { name: 'Bilal', countryCode: '+92', phoneNumber: '12' },
      }).problem,
    ).toEqual(problem('Phone number is too short'));
  });
});

describe('readDateOfBirth', () => {
  const problem = (message: string) => ({ field: 'dateOfBirth', message });

  it('skips, clears or saves a real past date', () => {
    expect(run(readDateOfBirth, {})).toEqual({ problem: null, update: {} });
    expect(run(readDateOfBirth, { dateOfBirth: null }).update).toEqual({ dateOfBirth: null });
    expect(run(readDateOfBirth, { dateOfBirth: '1994-05-12' }).update).toEqual({
      dateOfBirth: '1994-05-12',
    });
  });

  it('refuses a malformed, impossible, future or too-early date', () => {
    const format = problem('Date of birth must be a date like 1994-05-12');
    expect(run(readDateOfBirth, { dateOfBirth: '12/05/1994' }).problem).toEqual(format);
    expect(run(readDateOfBirth, { dateOfBirth: '1994-02-30' }).problem).toEqual(format);
    expect(run(readDateOfBirth, { dateOfBirth: '2026-12-07' }).problem).toEqual(
      problem('Date of birth cannot be in the future'),
    );
    expect(run(readDateOfBirth, { dateOfBirth: '1899-12-31' }).problem).toEqual(
      problem('Date of birth must be in 1900 or later'),
    );
  });
});
