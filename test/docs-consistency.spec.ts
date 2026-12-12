import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/*
  Spec M7-07: the living docs name only scripts, variables and paths that exist,
  so a renamed script or a moved file breaks a test instead of a newcomer's setup.
  Specs, notes, milestones, PROGRESS, prompts, the full requirements and
  SETUP-M0 are history and are not scanned.
*/

const ROOT = process.cwd();
const read = (file: string): string => readFileSync(path.join(ROOT, file), 'utf8');

/** Markdown files under a folder, as repo paths with forward slashes. */
const walk = (dir: string, skip: string[] = []): string[] =>
  readdirSync(path.join(ROOT, dir)).flatMap((name) => {
    const file = path.posix.join(dir, name);
    if (skip.some((folder) => `${file}/`.startsWith(folder))) return [];
    if (statSync(path.join(ROOT, file)).isDirectory()) return walk(file, skip);
    return name.endsWith('.md') ? [file] : [];
  });

/** Imported Prisma skills are git-ignored (not ours, not in CI); only project skills are scanned. */
const IMPORTED_SKILLS = read('.gitignore')
  .split(/\r?\n/)
  .filter((line) => line.startsWith('.agents/skills/'));

const SCANNED_DOCS = [
  'README.md',
  'AGENTS.md',
  'docs/README.md',
  'docs/STANDARDS.md',
  'docs/SETUP-LOCAL-TEST-DB.md',
  ...walk('docs/reference'),
  ...walk('.agents/skills', IMPORTED_SKILLS),
];

const SCRIPTS = Object.keys(
  (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts,
);

/** `npm run <name>` names in a doc. A line about the web repo names the web's own scripts, so it is skipped. */
const npmRunNames = (doc: string): string[] =>
  doc
    .split('\n')
    .filter((line) => !/web repo|turaco-ventures\b(?!-api)|turaco-web/i.test(line))
    .flatMap((line) => [...line.matchAll(/npm run ([\w:-]+)/g)].map((match) => match[1] ?? ''));

/** The first column of the README's "Scripts" table. */
const readmeScripts = (readme: string): string[] => {
  const section = readme.split(/^## /m).find((part) => part.startsWith('Scripts')) ?? '';
  return [...section.matchAll(/^\| `([^`]+)` *\|/gm)].map((match) => match[1] ?? '');
};

/** The keys of `AppConfig`: every variable the app's config reads. */
const configVariables = (source: string): string[] => {
  const body = source.split('export type AppConfig = {')[1]?.split('};')[0] ?? '';
  return [...body.matchAll(/^\s+([A-Z][A-Z0-9_]*)\??:/gm)].map((match) => match[1] ?? '');
};

/** Variables `.env.example` sets, including the commented-out ones (`# NAME=`). */
const exampleVariables = (example: string): string[] =>
  [...example.matchAll(/^#? ?([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1] ?? '');

/** The first column of the runbook's "Variables" table. */
const runbookVariables = (runbook: string): string[] => {
  const section = runbook.split(/^## /m).find((part) => part.startsWith('Variables')) ?? '';
  return [...section.matchAll(/^\| `([A-Z][A-Z0-9_]*)` *\|/gm)].map((match) => match[1] ?? '');
};

const FILE_EXTENSIONS = /\.(md|json|ts|js|mjs|cjs|yaml|yml|prisma|example)$/;

/** Backticked repo paths: a folder path or a file name with a known extension; no URLs, routes or placeholders. */
const repoPaths = (doc: string): string[] =>
  [...doc.matchAll(/`([^`\s]+)`/g)]
    .map((match) => match[1] ?? '')
    .filter((token) => !/[:<>*{}]/.test(token) && !token.startsWith('/'))
    .filter((token) => !token.startsWith('turaco-ventures/'))
    .filter((token) => /^[\w.@()[\]-]+(\/[\w.@()[\]-]+)*\/?$/.test(token))
    .filter((token) => token.includes('/') || FILE_EXTENSIONS.test(token));

/** Root folders `.gitignore` lists as `/name/`: made by a script (such as `data/geoip/`), so never in a fresh clone or CI. */
const ignoredRootFolders = (gitignore: string): string[] =>
  gitignore
    .split(/\r?\n/)
    .filter((line) => /^\/[\w.-]+\/$/.test(line))
    .map((line) => line.slice(1));

const GENERATED_FOLDERS = ignoredRootFolders(read('.gitignore'));

/** Every `src/` source file the app or a tool runs (no tests, no generated client). */
const sourceText = (dir = 'src'): string =>
  readdirSync(path.join(ROOT, dir))
    .map((name) => path.posix.join(dir, name))
    .filter((file) => file !== 'src/generated')
    .map((file) => {
      if (statSync(path.join(ROOT, file)).isDirectory()) return sourceText(file);
      return file.endsWith('.ts') && !file.endsWith('.spec.ts') ? read(file) : '';
    })
    .join('\n');

describe('the docs name only what exists (spec M7-07)', () => {
  it('scans the living docs and only the project skills', () => {
    expect(SCANNED_DOCS).toEqual(
      expect.arrayContaining(['README.md', 'docs/reference/deployment-runbook.md']),
    );
    expect(SCANNED_DOCS).toContain('.agents/skills/tdd-cycle/SKILL.md');
    expect(SCANNED_DOCS.some((file) => file.startsWith('.agents/skills/prisma-cli/'))).toBe(false);
  });

  it('the README lists every script once, and no other (AC-2)', () => {
    const listed = readmeScripts(read('README.md'));
    const twice = listed.filter((name, index) => listed.indexOf(name) !== index);
    const report = [
      ...SCRIPTS.filter((name) => !listed.includes(name)).map(
        (name) => `README.md does not list the script \`${name}\``,
      ),
      ...listed
        .filter((name) => !SCRIPTS.includes(name))
        .map((name) => `README.md lists \`${name}\`, which is not a script`),
      ...twice.map((name) => `README.md lists \`${name}\` twice`),
    ];
    expect(report).toEqual([]);
  });

  it('every `npm run` in the living docs is a script (AC-3)', () => {
    const report = SCANNED_DOCS.flatMap((file) =>
      npmRunNames(read(file))
        .filter((name) => !SCRIPTS.includes(name))
        .map((name) => `${file} names \`npm run ${name}\`, which is not a script`),
    );
    expect(report).toEqual([]);
  });

  it('every config variable is in .env.example and the runbook, and they name no other (AC-4)', () => {
    const variables = configVariables(read('src/config/config.types.ts'));
    expect(variables).toContain('DATABASE_URL');
    const source = sourceText();
    const example = exampleVariables(read('.env.example'));
    const runbook = runbookVariables(read('docs/reference/deployment-runbook.md'));
    const report = [
      ...variables
        .filter((name) => !example.includes(name))
        .map((name) => `.env.example does not name \`${name}\``),
      ...variables
        .filter((name) => !runbook.includes(name))
        .map((name) => `docs/reference/deployment-runbook.md does not list \`${name}\``),
      ...example
        .filter((name) => !source.includes(name))
        .map((name) => `.env.example names \`${name}\`, which the code never reads`),
      ...runbook
        .filter((name) => !variables.includes(name))
        .map(
          (name) =>
            `docs/reference/deployment-runbook.md lists \`${name}\`, which the config never reads`,
        ),
    ];
    expect(report).toEqual([]);
  });

  it('every backticked path in the two READMEs exists (AC-5)', () => {
    const report = ['README.md', 'docs/README.md'].flatMap((file) =>
      repoPaths(read(file))
        .filter((token) => !GENERATED_FOLDERS.some((folder) => token.startsWith(folder)))
        .filter((token) => !existsSync(path.join(ROOT, token)))
        .map((token) => `${file} names \`${token}\`, which does not exist`),
    );
    expect(report).toEqual([]);
  });

  it('reads names, tables, variables and paths as intended', () => {
    expect(
      npmRunNames('Run `npm run lint`, then npm run db:seed.\nIn the web repo: npm run api:sync'),
    ).toEqual(['lint', 'db:seed']);
    expect(
      readmeScripts(
        '## Scripts\n\n| Script | Does |\n| --- | --- |\n| `lint` | x |\n\n## Next\n| `y` | z |',
      ),
    ).toEqual(['lint']);
    expect(
      configVariables(
        'export type AppConfig = {\n  NODE_ENV: NodeEnv;\n  SENTRY_DSN?: string;\n};\nX: 1',
      ),
    ).toEqual(['NODE_ENV', 'SENTRY_DSN']);
    expect(exampleVariables('# Port\nPORT="4000"\n# SEED_X=\n# not a variable: X=1')).toEqual([
      'PORT',
      'SEED_X',
    ]);
    expect(
      runbookVariables(
        '## Variables\n\n| Variable | Where |\n| --- | --- |\n| `PORT` | x |\n\n## Logs\n| `Y` |',
      ),
    ).toEqual(['PORT']);
    expect(
      repoPaths(
        '`src/main.ts` `.env.example` `npm run lint` `/api/v1/health` `docs/<id>.md` `foo`',
      ),
    ).toEqual(['src/main.ts', '.env.example']);
    expect(
      ignoredRootFolders('node_modules\n/coverage\n# x\n/backup/\n/counts.json\n/data/'),
    ).toEqual(['backup/', 'data/']);
  });
});
