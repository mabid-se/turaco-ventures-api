/**
 * Pure rules of the production install (M9-12). It leaves out every optional
 * package, which keeps test tools off the server (M0-10) but also drops the
 * image program `sharp` needs, so that one is added back by name.
 */

/** Test tools that must never reach the server. */
const TEST_TOOLS = ['vitest', 'vite', 'picomatch'];

export type Computer = {
  platform: string;
  arch: string;
  /** Alpine Linux (our Docker image) uses musl; Render's Linux does not. */
  musl: boolean;
};

/**
 * The packages to install, with the exact versions this `sharp` asks for.
 * The second one, the image library, is a separate package on Linux only.
 */
export function imageProgramPackages(
  sharpOptional: Record<string, string>,
  { platform, arch, musl }: Computer,
): string[] {
  const target = `${platform}${musl ? 'musl' : ''}-${arch}`;
  const program = `@img/sharp-${target}`;
  if (sharpOptional[program] === undefined) {
    throw new Error(`sharp has no image program for ${target}`);
  }
  return [program, `@img/sharp-libvips-${target}`]
    .filter((name) => sharpOptional[name] !== undefined)
    .map((name) => `${name}@${sharpOptional[name]}`);
}

/** The test tools among installed package folders, also nested ones. */
export function testToolsIn(folders: string[]): string[] {
  return folders.filter((folder) =>
    TEST_TOOLS.includes(folder.slice(folder.lastIndexOf('node_modules/') + 13)),
  );
}
