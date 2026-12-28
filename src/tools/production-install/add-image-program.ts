import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { imageProgramPackages } from './production-install.logic.js';

/**
 * `npm run image-program`: adds `sharp`'s image program for this computer to a
 * production install (M9-12 AC-1). Render and the Dockerfile run it after they
 * leave out the optional packages. package.json and the lockfile do not change;
 * CI passes `--save --package-lock-only` in its throwaway copy to audit it.
 */

/** Node reports a glibc version, except on musl systems such as Alpine. */
function usesMusl(): boolean {
  if (process.platform !== 'linux' || process.report === undefined) {
    return false;
  }
  const report = process.report.getReport() as { header?: { glibcVersionRuntime?: string } };
  return report.header?.glibcVersionRuntime === undefined;
}

const sharpPackage = JSON.parse(readFileSync('node_modules/sharp/package.json', 'utf8')) as {
  optionalDependencies: Record<string, string>;
};
const packages = imageProgramPackages(sharpPackage.optionalDependencies, {
  platform: process.platform,
  arch: process.arch,
  musl: usesMusl(),
});

const npm = process.env.npm_execpath;
if (npm === undefined) {
  throw new Error('Run this with: npm run image-program');
}
const flags = ['--no-save', '--omit=dev', '--omit=optional', '--ignore-scripts', '--no-fund'];
const { status, error } = spawnSync(
  process.execPath,
  [npm, 'install', ...flags, ...process.argv.slice(2), ...packages],
  { stdio: 'inherit' },
);
if (error !== undefined) {
  throw error;
}
process.exitCode = status ?? 1;
