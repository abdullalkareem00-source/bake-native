import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

// Both the source module and the bundled CLI chunks are one directory below the package root.
export const cliRoot = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
// create-bake-app bundles the registry reader before the app has installed core, and release
// toolchain jobs import CLI helpers directly from a fresh checkout before `pnpm install`.
const workspaceCoreRoot = join(cliRoot, '../core');
const resolveDir = (id: string, fallback: string, marker: string) => {
  try {
    return dirname(require.resolve(id));
  } catch (error: any) {
    if (error?.code === 'MODULE_NOT_FOUND' && existsSync(join(fallback, marker))) return fallback;
    throw error;
  }
};
export const coreRoot = /* @__PURE__ */ resolveDir('@bake-native/core/package.json', workspaceCoreRoot, 'package.json');
export const coreSource = /* @__PURE__ */ resolveDir('@bake-native/core/host', join(workspaceCoreRoot, 'src'), 'host.js');
export const packageRoot = cliRoot;

export function readCliJson(file: string): any {
  return JSON.parse(readFileSync(join(cliRoot, file), 'utf8'));
}

export function readCoreJson(file: string): any {
  return JSON.parse(readFileSync(join(coreRoot, file), 'utf8'));
}

export function readPackageJson(file: string): any {
  return readCliJson(file);
}
