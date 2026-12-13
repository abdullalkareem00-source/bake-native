// @bake-native/testing/simctl: iOS Simulator captures for the e2e harness.
//
// `simctl io <udid> screenshot <path>` does not write the PNG itself: SimRenderServer (a
// CoreSimulator XPC service) does. Its sandbox asks TCC for the volume of <path>; for a path on
// an external volume (this repository lives on one) that is
// kTCCServiceSystemPolicyRemovableVolumes. While that prompt waits for an answer on the Mac's
// screen, simctl waits too, with no timeout, and every capture hangs until a test runner
// kills its worker (the simctl process then lingers as an orphan). A path on the system volume
// needs no prompt. So captures go to the system temp directory first, then get copied to their
// destination, each with a timeout that kills simctl.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A leased simulator may live outside CoreSimulator's default device set. */
export function simctlArgs(...args: string[]) {
  const set = process.env.E2E_IOS_DEVICE_SET;
  return set ? ['simctl', '--set', set, ...args] : ['simctl', ...args];
}

let scratch;

/** A private directory on the system volume (never under /Volumes). */
export function captureDir() {
  if (scratch) return scratch;
  let base = realpathSync(tmpdir());
  if (base.startsWith('/Volumes/')) base = '/private/tmp';
  scratch = mkdtempSync(join(base, 'bake-simctl-'));
  process.once('exit', () => rmSync(scratch, { recursive: true, force: true }));
  return scratch;
}

let count = 0;

/**
 * Screenshot a booted simulator to `out` (PNG). `args` go before the path (`--display=1`).
 * Each attempt is killed after `timeoutMs`; a timed-out attempt is retried up to `attempts`
 * times in all. Other simctl errors are thrown at once, except one: a simulator with more than
 * one display (iPhone Duo) makes simctl refuse without `--display`; given `pixelSize` (the app
 * window in device px) and no `--display` in `args`, the display of that size is picked.
 */
export function simctlScreenshot(
  udid: any,
  out: any,
  { args = [], pixelSize, timeoutMs = 30000, attempts = 2, exec = execFileSync }: any = {},
) {
  const dir = captureDir();
  mkdirSync(dirname(out), { recursive: true });
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const tmp = join(dir, `${++count}.png`);
    try {
      exec('xcrun', simctlArgs('io', udid, 'screenshot', ...args, tmp), {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: timeoutMs,
        killSignal: 'SIGKILL',
      });
      copyFileSync(tmp, out);
      return out;
    } catch (error) {
      const display = !args.some((a) => a.startsWith('--display')) && pixelSize && displayFor(error, pixelSize);
      if (display)
        return simctlScreenshot(udid, out, { args: [...args, `--display=${display}`], timeoutMs, attempts, exec });
      if (!isTimeout(error)) throw error;
      lastError = error;
    } finally {
      rmSync(tmp, { force: true });
    }
  }
  throw new Error(
    `simctl io ${udid} screenshot did not answer within ${timeoutMs} ms (${attempts} attempts). ` +
      'Look for a permission prompt on the Mac (SimRenderServer asking for a volume) or a stuck ' +
      'CoreSimulatorService; the capture itself went to ' +
      dir,
    { cause: lastError },
  );
}

/**
 * The display simctl lists in its "Cannot choose between N displays" error whose pixel size is
 * `[width, height]` (either orientation); null when none or several match.
 *   --display=3  LCD-1 (primary-1) 2007x2853
 *   --display=1  LCD (primary) 1398x2034
 */
export function displayFor(error, [width, height]) {
  const [w, h] = [Math.round(width), Math.round(height)];
  const ids = (displaysIn(error) ?? [])
    .filter((d) => (d.width === w && d.height === h) || (d.width === h && d.height === w))
    .map((d) => d.id);
  return [...new Set(ids)].length === 1 ? ids[0] : null;
}

/** The displays simctl lists in its "Cannot choose between N displays" error ({ id, width,
 *  height }, in its order); null for any other error. */
export function displaysIn(error) {
  const text = `${error?.stderr ?? ''}${error?.message ?? ''}`;
  if (!/Cannot choose between \d+ displays/.test(text)) return null;
  const seen = new Map();
  for (const [, id, a, b] of text.matchAll(/--display=(\d+)\s.*?(\d+)x(\d+)/g)) {
    if (!seen.has(id)) seen.set(id, { id, width: +a, height: +b });
  }
  return [...seen.values()];
}

/**
 * The simulator's displays: `[]` when it has one (simctl needs no `--display`), else the ids and
 * pixel sizes simctl lists (iPhone Duo: two panels, only one lit at a time).
 */
export function simctlDisplays(udid: any, { exec = execFileSync }: any = {}) {
  const tmp = join(captureDir(), `${++count}.png`);
  try {
    exec('xcrun', simctlArgs('io', udid, 'screenshot', tmp), {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30000,
      killSignal: 'SIGKILL',
    });
    return [];
  } catch (error) {
    const displays = displaysIn(error);
    if (!displays) throw error;
    return displays;
  } finally {
    rmSync(tmp, { force: true });
  }
}

function isTimeout(error) {
  return error?.code === 'ETIMEDOUT' || error?.signal === 'SIGKILL' || error?.signal === 'SIGTERM';
}
