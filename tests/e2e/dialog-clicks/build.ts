// Builds what e2e.dialog-clicks.config.ts runs: tests/dialog-clicks for web (dist/web) and, on a
// Mac, dist/mac and the debug macOS host (Parity5Mac --serve). The host needs a debug-featured
// core for `bake inspect tree` (BAKE_RUST_FEATURES=perf-monitor tools/build-rust-apple.sh).
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const app = join(repo, 'tests/dialog-clicks');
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
