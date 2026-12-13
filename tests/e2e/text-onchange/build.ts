// Builds what e2e.text-onchange.config.ts and e2e.text-onchange-octane.config.ts run on the web:
// tests/text-onchange/react and tests/text-onchange/octane (dist/web). iOS and Android run them
// as the catalog rows react/text-onchange and octane/text-onchange of the brownfield app
// (examples/ios-brownfield/build-octane.sh, then build and install the app;
// examples/android-brownfield/make.ts).
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
for (const app of ['react', 'octane']) {
  execFileSync(
    process.execPath,
    [
      join(repo, 'packages/cli/dist/bake.js'),
      'build',
      '--target',
      'web',
      '--root',
      join(repo, 'tests/text-onchange', app),
    ],
    { stdio: 'inherit', cwd: repo },
  );
}
