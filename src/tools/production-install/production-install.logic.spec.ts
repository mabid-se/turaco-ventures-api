import { readFileSync } from 'node:fs';
import { imageProgramPackages, testToolsIn } from './production-install.logic.js';

const OPTIONAL = {
  '@img/sharp-libvips-linux-x64': '1.3.5',
  '@img/sharp-libvips-linuxmusl-x64': '1.3.5',
  '@img/sharp-linux-x64': '0.35.6',
  '@img/sharp-linuxmusl-x64': '0.35.6',
  '@img/sharp-win32-x64': '0.35.6',
};

describe('production install (M9-12 AC-1 to AC-3)', () => {
  it('picks the image program for Render (Linux) and for the Docker image (Alpine)', () => {
    const linux = { platform: 'linux', arch: 'x64' };
    expect(imageProgramPackages(OPTIONAL, { ...linux, musl: false })).toEqual([
      '@img/sharp-linux-x64@0.35.6',
      '@img/sharp-libvips-linux-x64@1.3.5',
    ]);
    expect(imageProgramPackages(OPTIONAL, { ...linux, musl: true })).toEqual([
      '@img/sharp-linuxmusl-x64@0.35.6',
      '@img/sharp-libvips-linuxmusl-x64@1.3.5',
    ]);
  });

  it('needs one package on Windows, where the image library is inside it', () => {
    const windows = { platform: 'win32', arch: 'x64', musl: false };
    expect(imageProgramPackages(OPTIONAL, windows)).toEqual(['@img/sharp-win32-x64@0.35.6']);
  });

  it('refuses a computer the image program is not made for', () => {
    const unknown = { platform: 'linux', arch: 'mips', musl: false };
    expect(() => imageProgramPackages(OPTIONAL, unknown)).toThrow(
      'sharp has no image program for linux-mips',
    );
  });

  it('finds test tools at any depth, and nothing with a similar name', () => {
    expect(
      testToolsIn([
        'node_modules/vitest',
        'node_modules/a/node_modules/picomatch',
        'node_modules/@x/vite',
        'node_modules/vite-node',
        'node_modules/sharp',
      ]),
    ).toEqual(['node_modules/vitest', 'node_modules/a/node_modules/picomatch']);
  });

  it('Render ends its build with the install that CI checks', () => {
    const render = readFileSync('render.yaml', 'utf8');
    expect(render).toMatch(/npm run prune:production\r?\n\s+startCommand:/);
  });
});
