// Builds the web target the e2e flows open (.out/web).
// The iOS target runs the brownfield app as installed on the simulator, built from a commit;
// for web and iOS to show the same app, the web build defaults to examples/app at git HEAD (so
// uncommitted work in the tree does not leak in). APP_ROOT=<dir> builds that directory instead.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const out = join(here, '.out');
let root = process.env.APP_ROOT && resolve(process.env.APP_ROOT);
if (!root) {
  const src = join(out, 'src');
  rmSync(src, { recursive: true, force: true });
  mkdirSync(src, { recursive: true });
  const rev = process.env.APP_REV ?? 'HEAD';
  execFileSync('sh', ['-c', `git -C "${repo}" archive ${rev} examples/app | tar -x -C "${src}"`], { stdio: 'inherit' });
  root = join(src, 'examples/app');
  console.log(
    `examples/app @ ${execFileSync('git', ['-C', repo, 'rev-parse', '--short', rev], { encoding: 'utf8' }).trim()}`,
  );
}
execFileSync(
  'node',
  [join(repo, 'packages/cli/dist/bake.js'), 'build', '--root', root, '--target', 'web', '--out', out],
  {
    stdio: 'inherit',
  },
);
