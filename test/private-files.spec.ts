import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

/** M9-11 AC-9: `.gitignore` does not stop a file that is already in git, so this does. */
describe('private files stay out of git', () => {
  const inGit = (...paths: string[]): string[] =>
    execFileSync('git', ['ls-files', '--', ...paths], { encoding: 'utf8' })
      .split('\n')
      .filter((line) => line.length > 0);

  it("has none of the owner's signature files, nor a copy in another folder", () => {
    // Proves that the command works here.
    expect(inGit('package.json')).toEqual(['package.json']);
    expect(inGit('docs/signatures', '*stamp-b-signed*', '*M_Abid_signature*')).toEqual([]);
  });
});
