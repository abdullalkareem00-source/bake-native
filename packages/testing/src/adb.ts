// The adb fixture: what the Android parity5 and flicker tests do on the device that the engine
// protocol has no method for: display overrides (`wm size` / `wm density`), the system font scale,
// bundle pushes into a debug app (`run-as`), broadcasts to the test activity, and captures at
// device pixels (`screencap`). e2e's own screenshots are stored at 1x, so pixel gates read these.
//
// The adb server may be local or on another machine: `server: 'tcp:127.0.0.1:15037'` sets
// ADB_SERVER_SOCKET for every call (the Windows PC's adb server through an SSH tunnel). The client
// must then be the same platform-tools version as that server: a client of another version
// restarts the server it connects to.
//
// Overrides it makes are undone by `reset()` (also run when the fixture is torn down, after a
// failure too): `wm size reset`, `wm density reset`, `font_scale` back to 1.
import { execFile } from 'node:child_process';

/** Emulators another project's release gate owns: never driven from here. */
export const RESERVED_ANDROID_SERIALS = Object.freeze(['emulator-5554', 'emulator-5556', 'emulator-5558']);

/** Throws unless `serial` names a device we may drive. */
export function checkAndroidSerial(serial, from = 'serial') {
  if (!serial) throw new Error(`${from} is required: an Android device you booted (nothing here picks or boots one)`);
  if (RESERVED_ANDROID_SERIALS.includes(serial))
    throw new Error(`${serial} is reserved for another project; use another emulator`);
  return serial;
}

const quote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/**
 * @param {object} options
 * @param {string} options.serial      the device (`adb -s`)
 * @param {string} [options.server]    ADB_SERVER_SOCKET, e.g. tcp:127.0.0.1:15037 (a remote adb server)
 * @param {string} [options.adb]       the adb executable (default `adb` on PATH)
 * @param {Record<string, string|undefined>} [options.env]  base environment (default process.env)
 * @param {number} [options.timeoutMs] per call (default 120 000)
 * @param {Function} [options.exec]    (file, args, opts) => Promise<{ stdout: Buffer, stderr: Buffer }> (tests)
 */
export function createAdb({ serial, server, adb = 'adb', env = process.env, timeoutMs = 120000, exec }: any = {}) {
  checkAndroidSerial(serial, 'createAdb({ serial })');
  const callEnv = { ...env, ...(server ? { ADB_SERVER_SOCKET: server } : {}) };
  const spawn =
    exec ??
    ((file, args, opts) =>
      new Promise((resolve, reject) => {
        execFile(file, args, { ...opts, encoding: 'buffer', maxBuffer: 256 << 20 }, (error, stdout, stderr) => {
          if (error) {
            error.message = `${file} ${args.join(' ')}: ${String(stderr || error.message)
              .trim()
              .split('\n')
              .slice(-3)
              .join(' | ')}`;
            reject(error);
          } else resolve({ stdout, stderr });
        });
      }));
  const overrides = { size: false, density: false, fontScale: false };

  /** `adb -s <serial> <args>`; stdout as a Buffer. `timeoutMs`: this call's limit. */
  const raw = async (args, { timeoutMs: limit = timeoutMs } = {}) =>
    (await spawn(adb, ['-s', serial, ...args], { env: callEnv, timeout: limit })).stdout;
  /** `adb shell <cmd>`; stdout as trimmed text. */
  const shell = async (cmd: any, opts?: any) => (await raw(['shell', cmd], opts)).toString('utf8').trim();

  const api = {
    serial,
    server: server ?? null,
    raw,
    shell,
    /** `adb exec-out <cmd>`: binary-safe stdout. */
    execOut: (cmd) => raw(['exec-out', cmd]),
    /** The screen as a PNG at device pixels. */
    screencap: () => raw(['exec-out', 'screencap -p']),
    push: (local, remote) => raw(['push', local, remote]).then(() => undefined),
    install: (apk, { replace = true } = {}) => raw(['install', ...(replace ? ['-r'] : []), apk]).then(() => undefined),
    /** A command as the debug app `pkg` (its files/ directory and data). */
    runAs: (pkg, cmd) => shell(`run-as ${pkg} sh -c ${quote(cmd)}`),
    /** `am broadcast -a <action>`, with string extras. */
    broadcast: (action, extras = {}) =>
      shell(
        [
          'am broadcast -a',
          quote(action),
          ...Object.entries(extras).map(([k, v]) => `--es ${quote(k)} ${quote(v)}`),
        ].join(' '),
      ),
    getprop: (name) => shell(`getprop ${quote(name)}`),
    /** Display override: `size` [w, h] px (null resets it), `density` dpi (null resets it). */
    async display({ size, density }: any = {}) {
      if (size !== undefined) {
        await shell(size ? `wm size ${size[0]}x${size[1]}` : 'wm size reset');
        overrides.size = !!size;
      }
      if (density !== undefined) {
        await shell(density ? `wm density ${density}` : 'wm density reset');
        overrides.density = !!density;
      }
    },
    /** The system font scale (1 = default). Left alone when the device already has it (a change
     *  is a configuration change of every app); read from the device each time, so a scale another
     *  test file left behind is never taken for the one asked. */
    async fontScale(scale) {
      const want = Number(scale);
      const now = Number((await shell('settings get system font_scale')) || 'NaN');
      if (now === want || (Number.isNaN(now) && want === 1)) return;
      await shell(`settings put system font_scale ${want}`);
      overrides.fontScale = want !== 1;
    },
    /** Undoes every override this instance made. Never throws: it runs on failure paths. */
    async reset() {
      const errors = [];
      const undo = async (key, cmd) => {
        if (!overrides[key]) return;
        try {
          await shell(cmd);
          overrides[key] = false;
        } catch (e) {
          errors.push(e.message);
        }
      };
      await undo('size', 'wm size reset');
      await undo('density', 'wm density reset');
      await undo('fontScale', 'settings put system font_scale 1');
      return errors;
    },
  };
  return api;
}

/**
 * The `adb` test fixture, for `test.extend({ adb: adbFixture(...) })`. Options are resolved per
 * test from the run's environment: `serial` (default E2E_ANDROID_SERIAL) and `server` (default
 * E2E_ADB_SERVER_SOCKET, e.g. tcp:127.0.0.1:15037 for the PC's adb server). Overrides are undone
 * after every test.
 */
export function adbFixture({ serial, server, ...rest }: any = {}) {
  return async ({}, use) => {
    const adb = createAdb({
      serial: serial ?? process.env.E2E_ANDROID_SERIAL,
      server: server ?? (process.env.E2E_ADB_SERVER_SOCKET || undefined),
      ...rest,
    });
    try {
      await use(adb);
    } finally {
      await adb.reset();
    }
  };
}
