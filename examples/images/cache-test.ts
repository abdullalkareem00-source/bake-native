#!/usr/bin/env node
// The 100-image grid on Windows, three launches against the local server (server.ts):
//   1. cold:        an empty image cache directory: every image comes from the network
//   2. warm:        a new process, same cache directory: every image from the disk cache, so the
//                   server sees no request at all (max-age 3600)
//   3. stale:       a second cache directory and max-age 0: every image from the network again
//   4. revalidate:  a new process on that directory: its stale entries are revalidated with
//                   If-None-Match and answered 304 (no body sent)
// Each launch waits until the app reported all 100 images (the server's count, or the time out)
// and closes the window. Prints a table; exits 1 when a run does not behave as above.
//
//   node packages/cli/dist/bake.js build --root examples/images --target windows --bake
//   cargo build --release --manifest-path examples/windows/Cargo.toml --bin bakenative-standalone
//   node examples/images/cache-test.ts [--exe <bakenative-standalone.exe>] [--cache <dir>]
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from './server.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const arg = (n, d?: any) => {
  const i = process.argv.indexOf(n);
  return i >= 0 ? process.argv[i + 1] : d;
};
const targetDir = process.env.CARGO_TARGET_DIR
  ? resolve(process.env.CARGO_TARGET_DIR)
  : join(repo, 'native/rust/target');
const exe = arg('--exe', join(targetDir, 'release/bakenative-standalone.exe'));
const bundle = join(here, 'dist/windows');
const cache = arg('--cache', mkdtempSync(join(tmpdir(), 'bake-image-cache-')));
const staleCache = mkdtempSync(join(tmpdir(), 'bake-image-cache-stale-'));
const COUNT = 100;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [what, path] of [
  ['exe', exe],
  ['bundle', join(bundle, 'app.hbc')],
]) {
  if (!existsSync(path)) {
    console.error(`${what} not found: ${path} (see the header of this file)`);
    process.exit(2);
  }
}

const { server, stats } = await start({ port: 8788, maxAge: 3600, quiet: true });
const reset = () => Object.assign(stats, { images: 0, notModified: 0, bytes: 0 });

/** One launch: waits until `done()` holds (or `ms`), then closes the app. */
async function launch(name, done, ms, dir = cache) {
  reset();
  const t0 = performance.now();
  const env = { ...process.env, BAKE_BUNDLE: bundle, BAKE_IMAGE_CACHE_DIR: dir };
  const child = spawn(exe, [], { env, stdio: 'ignore' });
  let at = null;
  while (performance.now() - t0 < ms) {
    if (done()) {
      at = performance.now() - t0;
      break;
    }
    await sleep(25);
  }
  // Let the last decodes land, then close.
  await sleep(name === 'warm' ? 2500 : 500);
  child.kill();
  await new Promise((r) => child.once('exit', r));
  return { name, images: stats.images, notModified: stats.notModified, bytes: stats.bytes, ms: at && Math.round(at) };
}

const runs = [];
runs.push(await launch('cold', () => stats.images >= COUNT, 60_000));
const entries = readdirSync(cache).filter((f) => f.endsWith('.bin')).length;
// A warm launch: nothing reaches the server; wait the same budget to be sure.
runs.push(await launch('warm', () => false, 4000));
stats.maxAge = 0;
runs.push(await launch('stale', () => stats.images >= COUNT, 60_000, staleCache));
runs.push(await launch('revalidate', () => stats.notModified >= COUNT, 60_000, staleCache));
server.close();

console.log(`cache directory ${cache}: ${entries} entries after the cold run`);
console.log('run         200s  304s   bytes      all 100 after');
for (const r of runs)
  console.log(
    `${r.name.padEnd(11)} ${String(r.images).padStart(4)}  ${String(r.notModified).padStart(4)}  ${String(r.bytes).padStart(8)}   ${r.ms == null ? '-' : r.ms + ' ms'}`,
  );
const [cold, warm, stale, reval] = runs;
const failures = [];
if (cold.images !== COUNT) failures.push(`cold run: ${cold.images} images from the network, expected ${COUNT}`);
if (entries !== COUNT) failures.push(`cold run: ${entries} disk cache entries, expected ${COUNT}`);
if (warm.images !== 0 || warm.notModified !== 0)
  failures.push(`warm run: ${warm.images + warm.notModified} requests, expected none (disk cache)`);
if (stale.images !== COUNT) failures.push(`stale run: ${stale.images} images from the network, expected ${COUNT}`);
if (reval.notModified !== COUNT || reval.images !== 0)
  failures.push(`revalidate run: ${reval.notModified} 304s and ${reval.images} 200s, expected ${COUNT} and 0`);
if (!arg('--cache')) rmSync(cache, { recursive: true, force: true });
rmSync(staleCache, { recursive: true, force: true });
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('ok: the second launch drew every image from the cache, a stale cache revalidated with 304s');
