// Builds what e2e.react-ports.config.ts runs on the web: the React ports of pretext, the UI SDK
// showcase and Norrow, each served under its own path of one directory
// (tests/e2e/.out/react-ports/web/<app>/; the web build's base is './'). iOS and Android run the
// same ports as the Brownfield app's React rows (examples/ios-brownfield/build-octane.sh, then
// build and install the app; examples/android-brownfield/make.ts).
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const out = join(repo, 'tests/e2e/.out/react-ports/web');
export const PORTS = {
  pretext: 'examples/pretext/react',
  'ui-sdk-showcase': 'examples/ui-sdk-showcase/react',
  norrow: 'examples/norrow/react',
};
rmSync(out, { recursive: true, force: true });
for (const [name, dir] of Object.entries(PORTS)) {
  execFileSync(
    process.execPath,
    [join(repo, 'packages/cli/dist/bake.js'), 'build', '--target', 'web', '--root', join(repo, dir)],
    { stdio: 'inherit', cwd: repo },
  );
  mkdirSync(join(out, name), { recursive: true });
  cpSync(join(repo, dir, 'dist/web'), join(out, name), { recursive: true });
}
