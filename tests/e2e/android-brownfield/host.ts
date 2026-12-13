// examples/android-brownfield as the Android e2e host (the app users run is the app the tests run),
// as examples/ios-brownfield is on iOS. One app holds both tabs (React, Octane): `--es open <name>`
// opens an Octane row, `--es open react/<name>` a React row.
//   PKG, CATALOG               the application id and the catalog screen
//   OCTANE_TAB                 the `am start` extra that starts the home on the Octane tab
//   apk()                      the release APK (BAKE_BROWNFIELD_APK=<file>: that one; else make.ts
//                              --no-run unless BAKE_BROWNFIELD_SKIP_BUILD=1
//                              and it exists; BAKE_BROWNFIELD_ABIS, default arm64-v8a)
//   buildBundle(dir, env)      `bake build --target android` of an example with extra build env (a
//                              test variant, e.g. VITE_VIDEO_SOURCE=asset), its dist/android
//   pushBundle(adb, dist, as)  the bundle under the app's external files dir (files/e2e/<as>)
//   findRow(adb, title)        a catalog row's centre, scrolled into view (for a real tap)
//   openScreen(adb, name, o)   the screen through the catalog's test entry: a cold process with the
//                              catalog up, then `--es open <name>` (`bundle`: the pushed bundle)
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP } from '../../../examples/brownfield-catalog.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const repo = resolve(here, '../../..');
/** The application id and the catalog screen: the class is the Kotlin namespace's, not the
 *  application id's, so `am start -n` names it in full. */
export const PKG = APP.id;
export const CATALOG = `${PKG}/com.bakenative.examples.brownfield.CatalogActivity`;
/** The `am start` extra that starts the home on the Octane tab (React without it). A test that taps
 *  an Octane row by its title passes it: the React tab has rows of the same titles. */
export const OCTANE_TAB = '-e BakeE2ETab octane';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export function apk() {
  // An APK built before (another commit or ABI, e.g. to compare with main): used as is.
  if (process.env.BAKE_BROWNFIELD_APK) return process.env.BAKE_BROWNFIELD_APK;
  const path = join(repo, 'examples/android-brownfield/app/build/outputs/apk/release/app-release.apk');
  if (process.env.BAKE_BROWNFIELD_SKIP_BUILD && existsSync(path)) return path;
  execFileSync(
    process.execPath,
    [
      join(repo, 'examples/android-brownfield/make.ts'),
      '--no-run',
      '--abis',
      process.env.BAKE_BROWNFIELD_ABIS ?? 'arm64-v8a',
    ],
    { stdio: 'inherit', cwd: repo },
  );
  return path;
}

/** Builds `dir` (repo-relative) for Android with `env` added; returns its dist/android. */
export function buildBundle(dir, env = {}) {
  const dist = join(repo, dir, 'dist/android');
  rmSync(dist, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [join(repo, 'packages/cli/dist/bake.js'), 'build', '--target', 'android', '--root', join(repo, dir)],
    { stdio: 'inherit', cwd: repo, env: { ...process.env, ...env } },
  );
  if (!existsSync(join(dist, 'app.hbc'))) throw new Error(`${dist}/app.hbc was not built`);
  return dist;
}

/** Recursively lists POSIX relative subdirectories under `rootDir`. */
function relativeSubdirs(rootDir) {
  const dirs = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const full = join(dir, entry.name);
      dirs.push(relative(rootDir, full).replaceAll('\\', '/'));
      walk(full);
    }
  };
  walk(rootDir);
  return dirs;
}

/** Pushes bundle directory `dist` to the app's files/e2e/<as>; returns the `bundle` extra (e2e/<as>). */
export async function pushBundle(adb, dist, as) {
  const remote = `/sdcard/Android/data/${PKG}/files/e2e/${as}`;
  const dirs = [remote, ...relativeSubdirs(dist).map((d) => `${remote}/${d}`)];
  await adb.shell(`rm -rf ${remote} && mkdir -p ${dirs.join(' ')}`);
  await adb.raw(['push', `${dist.replaceAll('\\', '/')}/.`, remote]);
  // The shell owns the pushed directories. The Release app must be able to traverse them.
  await adb.shell(`chmod -R o+rX ${remote}`);
  return `e2e/${as}`;
}

/** Opens screen `name` (a catalog row, or any name with `bundle`) in a cold process, catalog first. */
export async function openScreen(adb, name, { bundle, clearFrames = false } = {}) {
  await adb.shell(`am force-stop ${PKG}`);
  await adb.shell(`am start -n ${CATALOG}${clearFrames ? ' --ez clearFrames true' : ''}`);
  await pause(2000);
  await adb.shell(`am start -n ${CATALOG} --es open ${name}${bundle ? ` --es bundle ${bundle}` : ''}`);
}

/**
 * The centre of the catalog row titled `title`, scrolled into view first (an exact text match in a
 * uiautomator dump; the catalog scrolls by swipes until the row is between the action bar and the
 * navigation bar). Call it before recording: dumps and swipes are not the measured tap.
 */
export async function findRow(adb, title, { tries = 12 } = {}) {
  const esc = title
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (let i = 0; i < tries; i++) {
    await adb.shell('uiautomator dump /sdcard/bake-catalog.xml');
    const xml = await adb.shell('cat /sdcard/bake-catalog.xml');
    const m = xml.match(new RegExp(`text="${esc}"[^>]*?bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`));
    if (m) {
      const [x1, y1, x2, y2] = m.slice(1).map(Number);
      const y = (y1 + y2) >> 1;
      if (y > 320 && y < 2050) return [(x1 + x2) >> 1, y];
      await adb.shell(y <= 320 ? 'input swipe 540 900 540 1500 300' : 'input swipe 540 1700 540 1000 300');
    } else {
      await adb.shell('input swipe 540 1700 540 900 300');
    }
    await pause(600);
  }
  throw new Error(`catalog row "${title}" not found`);
}
