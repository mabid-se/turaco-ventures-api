import { readString } from './config.readers.js';
import type { ConfigIssue, EnvSource } from './config.types.js';

/**
 * M9-03: the keys of the company's Google Contacts, apart from sign-in and
 * email. All three or none; without them the lead page hides the button.
 */
const GOOGLE_CONTACTS_ENV_NAMES = [
  'GOOGLE_CONTACTS_CLIENT_ID',
  'GOOGLE_CONTACTS_CLIENT_SECRET',
  'GOOGLE_CONTACTS_REFRESH_TOKEN',
] as const;

type GoogleContactsEnv = Partial<Record<(typeof GOOGLE_CONTACTS_ENV_NAMES)[number], string>>;

export function readGoogleContactsEnv(env: EnvSource, issues: ConfigIssue[]): GoogleContactsEnv {
  const values: GoogleContactsEnv = {};
  for (const name of GOOGLE_CONTACTS_ENV_NAMES) {
    const value = readString(env, name);
    if (value !== undefined) values[name] = value;
  }
  if (Object.keys(values).length === 0) return {};

  for (const name of GOOGLE_CONTACTS_ENV_NAMES) {
    if (values[name] === undefined) {
      const reason = 'required (set all three Google Contacts settings or none)';
      issues.push({ name, reason });
    }
  }
  return values;
}
