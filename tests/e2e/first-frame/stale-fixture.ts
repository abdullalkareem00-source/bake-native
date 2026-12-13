// The stale-bundle fixtures of first-frame/stale-snapshot.e2e.ts, the same on every target: each
// host's build calls these, so iOS, Android and the rest test the same pair.
//   staleSource(out)                   build B's sources: examples/app opening on Stats
//   assembleStale(bundles, { app, stale, staleHbc })  after both are built into `bundles`
//                                      (<bundles>/<name>/app.hbc ...): `stale` gets build A's
//                                      app.baked, `staleHbc` is A's folder with B's app.hbc
// Catalog rows (name | title), the titles the test taps:
//   stale      Stale snapshot (app.baked of another build)
//   stale-hbc  Stale app.hbc (another build's manifest)   (built from examples/app, then patched)
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '../../..');

export const STALE_ROWS = {
  stale: {
    title: 'Stale snapshot (app.baked of another build)',
    subtitle: "app.hbc opens on Stats, app.baked is the Starter screen's",
  },
  'stale-hbc': {
    title: "Stale app.hbc (another build's manifest)",
    subtitle: "app.hbc opens on Stats; manifest, app.css and app.baked are the Starter build's",
  },
};

/** Writes build B's sources (examples/app opening on Stats instead of Starter) to `out`. */
export function staleSource(out) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(repo, 'examples/app/src'), join(out, 'src'), { recursive: true });
  cpSync(join(repo, 'examples/app/package.json'), join(out, 'package.json'));
  const app = join(out, 'src/App.tsrx');
  const before = readFileSync(app, 'utf8');
  const after = before.replace("const DEFAULT_DEMO = 'starter';", "const DEFAULT_DEMO = 'stats';");
  if (after === before)
    throw new Error(`${app}: no DEFAULT_DEMO = 'starter' to change (examples/app moved on: update stale-fixture.ts)`);
  writeFileSync(app, after);
  return out;
}

/**
 * The updates that replaced app.hbc only, in a folder of built bundles (`<bundles>/<name>/`):
 * `stale` (build B, from `staleSource`) gets build A's app.baked (`app`, examples/app); `staleHbc`
 * (a build of examples/app, build A) gets build B's app.hbc.
 */
export function assembleStale(bundles, { app = 'app', stale = 'stale', staleHbc = 'stale-hbc' } = {}) {
  copyFileSync(join(bundles, app, 'app.baked'), join(bundles, stale, 'app.baked'));
  copyFileSync(join(bundles, stale, 'app.hbc'), join(bundles, staleHbc, 'app.hbc'));
}
