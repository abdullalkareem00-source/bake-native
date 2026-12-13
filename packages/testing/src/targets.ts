// Shared e2e targets for our regression tests: one place that knows which app each target runs,
// which device it may use and how that device is named, so every config (counter, flicker,
// parity5, error overlay, ...) builds its targets the same way. The engine constructors come from
// the config (`mobile` from @e2e-dev/mobile, `web` from @e2e-dev/web), as `bakeWeb(web)` takes them:
// this package depends on @e2e-dev/core only.
//
// Devices are never picked: a target names the device the run was given (E2E_IOS_DEVICE,
// E2E_ANDROID_SERIAL, the PC emulator's BAKE_PC_ANDROID_SERIAL) and fails when there is none.
// A config that also has other targets still loads; only that target fails (`deviceOrUnset`).
import { fileURLToPath } from 'node:url';
import { checkAndroidSerial } from './adb.ts';
import { agentDeviceCloud, pcAndroid } from './providers.ts';

function parseDeviceList(raw: string | readonly string[] | undefined): string[] {
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean);
  if (typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const BUNDLES = Object.freeze({
  /** examples/ios-brownfield: the catalog's React and Octane tabs (and the parity5 / flicker hooks).
   *  The id is examples/brownfield-catalog.ts's APP. */
  iosBrownfield: 'com.bakenative.examples.brownfield',
  /** native/android/bakenative-demo: the demo and Parity5Activity. */
  androidDemo: 'com.bakenative.demo',
  /** examples/android-brownfield: the same catalog on Android (the Android e2e host). */
  androidBrownfield: 'com.bakenative.examples.brownfield',
});

/** The static server the web targets use (tests/parity/lib/serve.ts). */
export const SERVE = fileURLToPath(new URL('../../../tests/parity/lib/serve.ts', import.meta.url));

const unset = (name) => `${name}-is-not-set`;

/** `env[name]`, or a placeholder agent-device rejects (so only that target fails). */
export function deviceOrUnset(name, env = process.env) {
  return env[name] || unset(name);
}

/**
 * The iOS simulator target. Device: `device`, else E2E_IOS_DEVICE (UDID or name). Session: one
 * per simulator (`e2e-ios-<device>`), so runs on two simulators never share one. Give each
 * simulator its own target `name` (ios-17pro, ios-duo) when baselines differ per device:
 * `toHaveScreenshot` paths carry the target and OS, not the device.
 */
export function iosTarget(
  mobile: any,
  {
    name = 'ios',
    device,
    session,
    bundleId = BUNDLES.iosBrownfield,
    app = {},
    env = process.env,
    ...options
  }: any = {},
) {
  const list = parseDeviceList(device ?? env.E2E_IOS_DEVICE);
  const resolvedDevice = list.length > 1 ? list : (list[0] ?? unset('E2E_IOS_DEVICE'));
  const sessionBase = list.length > 1 ? `e2e-ios-pool` : `e2e-ios-${resolvedDevice}`;
  return {
    name,
    engine: mobile({
      platform: 'ios',
      device: resolvedDevice,
      session: session ?? env.E2E_IOS_SESSION ?? sessionBase,
      ...options,
    }),
    app: { bundleId, ...app },
  };
}

/**
 * An Android device (or comma-separated pool of emulators) on this machine. Device: `serial`,
 * else E2E_ANDROID_SERIAL (never a reserved one). The device engine reads an emulator serial as a
 * serial but any other string as a device name, so a phone (e.g. serial `<adb-serial>`, name "SM A185N")
 * also needs its agent-device name: `deviceName`, else E2E_ANDROID_DEVICE
 * (`agent-device devices --platform android`). Session: `session`, else E2E_ANDROID_SESSION, else
 * e2e's default (`e2e-android-<slot>`): two runs on two Android devices at once need two session names.
 */
export function androidTarget(
  mobile: any,
  {
    name = 'android',
    serial,
    deviceName,
    session,
    bundleId = BUNDLES.androidDemo,
    app = {},
    env = process.env,
    ...options
  }: any = {},
) {
  const serials = parseDeviceList(serial ?? env.E2E_ANDROID_SERIAL);
  for (const s of serials) checkAndroidSerial(s);
  const names = parseDeviceList(deviceName ?? env.E2E_ANDROID_DEVICE);
  const resolvedDevice =
    names.length > 1
      ? names
      : names.length === 1
        ? names[0]
        : serials.length > 1
          ? serials
          : (serials[0] ?? unset('E2E_ANDROID_SERIAL'));
  return {
    name,
    engine: mobile({
      platform: 'android',
      device: resolvedDevice,
      ...((session ?? env.E2E_ANDROID_SESSION) ? { session: session ?? env.E2E_ANDROID_SESSION } : {}),
      ...options,
    }),
    app: { bundleId, ...app },
  };
}

/**
 * Hosted iOS simulator or Android emulator target driven via `agent-device connect cloud`
 * (`providers.ts` `agentDeviceCloud`). Supports attaching to existing cloud sessions
 * (e.g. `provider: { sessions: ['demo'] }`) or leasing one fresh cloud device per worker slot.
 */
export function cloudMobileTarget(mobile: any, { name, platform, provider = {}, bundleId, app = {}, ...options }: any) {
  const resolvedName = name ?? `${platform}-cloud`;
  const resolvedBundle = bundleId ?? (platform === 'ios' ? BUNDLES.iosBrownfield : BUNDLES.androidBrownfield);
  return {
    name: resolvedName,
    engine: mobile({ platform, device: agentDeviceCloud(provider), ...options }),
    app: { bundleId: resolvedBundle, ...app },
  };
}

/**
 * The Android emulator on the Windows PC, leased through its agent-device proxy over Tailscale
 * or an SSH tunnel (providers.ts `pcAndroid`). One emulator: run it with `workers: 1`.
 */
export function pcAndroidTarget(
  mobile: any,
  { name = 'android-pc', provider = {}, bundleId = BUNDLES.androidDemo, app = {}, ...options }: any = {},
) {
  return {
    name,
    engine: mobile({ platform: 'android', device: pcAndroid(provider), ...options }),
    app: { bundleId, ...app },
  };
}

/**
 * A built `dist/web` served on a free port. `root`: the directory to serve, relative to the
 * config's directory (as the configs pass it to serve.ts today) or absolute.
 */
export function webTarget(
  web: any,
  {
    name = 'web',
    root,
    browser = 'webkit',
    viewport = { width: 440, height: 956 },
    colorScheme = 'light',
    reducedMotion = 'reduce',
    log = `.e2e/logs/${name}.log`,
    app = {},
    ...options
  }: any = {},
) {
  if (!root) throw new Error('webTarget({ root }): the dist/web directory to serve is required');
  return {
    name,
    engine: web({ browser, viewport, colorScheme, reducedMotion, ...options }),
    app: { url: 'http://127.0.0.1:0', command: { executable: 'node', args: [SERVE, root, '{port}'], log }, ...app },
  };
}
