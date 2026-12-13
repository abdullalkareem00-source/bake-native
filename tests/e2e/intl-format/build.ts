// Builds what e2e.intl-format.config.ts runs: tests/intl-format/react for web (dist/web), and on
// Windows the debug Windows exes with the app. iOS and Android run it as the catalog row
// react/intl-format of the brownfield app (examples/ios-brownfield/build-octane.sh, then build and
// install the app; examples/android-brownfield/make.ts).
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const app = join(repo, 'tests/intl-format/react');
const run = (args) => execFileSync(process.execPath, args, { stdio: 'inherit', cwd: repo });
run([join(repo, 'packages/cli/dist/bake.js'), 'build', '--target', 'web', '--root', app]);
if (process.platform === 'win32') {
  // --e2e: also bakenative-win-probe.exe, the Windows engine's driver (windowsEngine).
  run([join(repo, 'examples/windows/windows.ts'), '--app', 'tests/intl-format/react', '--debug', '--no-run', '--e2e']);
}
