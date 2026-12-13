// Builds what e2e.event-current-target.config.ts runs: tests/event-current-target/react for web
// (dist/web), on a Mac also dist/mac and the debug macOS host (Parity5Mac --serve), and on Windows
// the debug Windows exes with the app. iOS and Android run it as the catalog row
// react/event-targets of the brownfield app (examples/ios-brownfield/build-octane.sh, then build and
// install the app; examples/android-brownfield/make.ts).
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const app = join(repo, 'tests/event-current-target/react');
const run = (args) => execFileSync(process.execPath, args, { stdio: 'inherit', cwd: repo });
run([join(repo, 'packages/cli/dist/bake.js'), 'build', '--target', 'web', '--root', app]);
if (process.platform === 'darwin') {
  run([join(repo, 'packages/cli/dist/bake.js'), 'build', '--target', 'mac', '--root', app]);
  execFileSync(
    'swift',
    [
      'build',
      '--package-path',
      join(repo, 'tests/e2e/parity5/mac'),
      '--scratch-path',
      join(repo, 'tests/e2e/.e2e/parity5/mac-build'),
    ],
    { stdio: 'inherit' },
  );
}
if (process.platform === 'win32') {
  // --e2e: also bakenative-win-probe.exe, the Windows engine's driver (windowsEngine).
  run([
    join(repo, 'examples/windows/windows.ts'),
    '--app',
    'tests/event-current-target/react',
    '--debug',
    '--no-run',
    '--e2e',
  ]);
}
