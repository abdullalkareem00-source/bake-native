import { execFileSync } from 'node:child_process';
import { unlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface ConnectedBenchDevice {
  /** e2e target name (e.g. "ios-iphone-12", "android-sm-a185n"). */
  targetName: string;
  /** Stable key in benchmarks/results/latest.json (e.g. "iphone12", "galaxyA18", or slug). */
  deviceKey: string;
  platform: 'ios' | 'android';
  /** UDID on iOS (`devicectl`), adb serial on Android (`adb -s`). */
  deviceId: string;
  /** Human-readable name (e.g. "Apple iPhone 12", "Samsung Galaxy A18"). */
  name: string;
  /** Hardware model identifier (e.g. "iPhone13,2", "SM-A185N"). */
  model: string;
  /** OS & build descriptor (e.g. "iOS 26.6.1, arm64 Release", "Android 17, arm64-v8a Release"). */
  os: string;
  /** Display refresh rate in Hz (60, 90, 120). */
  refreshHz: number;
}

function slugKey(raw: string): string {
  const s = raw.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (s.includes('iphone12')) return 'iphone12';
  if (s.includes('galaxya18') || s.includes('sma185n')) return 'galaxyA18';
  return s || 'device';
}

function slugTarget(platform: 'ios' | 'android', raw: string): string {
  const s = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${platform}-${s || 'device'}`;
}

function inferIosRefreshHz(productType: string, marketingName: string): number {
  const s = `${productType} ${marketingName}`.toLowerCase();
  if (s.includes('pro') && !s.includes('11') && !s.includes('12')) return 120;
  return 60;
}

/**
 * Discovers wired/connected physical iOS devices on this macOS host via `xcrun devicectl`.
 * Honors `BENCH_IOS_DEVICE=<udid>` when explicitly specified.
 */
export function detectConnectedIosDevices(): ConnectedBenchDevice[] {
  if (process.platform !== 'darwin') return [];
  const tmpFile = join(tmpdir(), `bn-devicectl-${process.pid}-${Date.now()}.json`);
  try {
    execFileSync('xcrun', ['devicectl', 'list', 'devices', '--json-output', tmpFile], {
      stdio: ['ignore', 'ignore', 'ignore'],
      timeout: 8000,
    });
    const parsed = JSON.parse(readFileSync(tmpFile, 'utf8'));
    const wantedUdid = process.env.BENCH_IOS_DEVICE?.trim();
    const out: ConnectedBenchDevice[] = [];
    for (const d of parsed?.result?.devices ?? []) {
      const hp = d?.hardwareProperties ?? {};
      const dp = d?.deviceProperties ?? {};
      const cp = d?.connectionProperties ?? {};
      if (hp.platform !== 'iOS') continue;
      if (cp.transportType === 'sameMachine') continue; // skip simulators
      const udid: string | undefined = hp.udid;
      if (!udid) continue;
      if (wantedUdid) {
        if (udid !== wantedUdid) continue;
      } else if (cp.tunnelState !== 'connected') {
        continue;
      }
      const marketing = String(hp.marketingName || dp.name || 'iPhone');
      const model = String(hp.productType || 'iPhone');
      const osVer = dp.osVersionNumber ? `iOS ${dp.osVersionNumber}, ` : '';
      const fullName = marketing.toLowerCase().startsWith('apple ') ? marketing : `Apple ${marketing}`;
      out.push({
        targetName: slugTarget('ios', marketing),
        deviceKey: slugKey(marketing || model),
        platform: 'ios',
        deviceId: udid,
        name: fullName,
        model,
        os: `${osVer}arm64 Release`,
        refreshHz: inferIosRefreshHz(model, marketing),
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    try {
      unlinkSync(tmpFile);
    } catch {}
  }
}

function adbProp(serial: string, prop: string): string {
  try {
    return execFileSync('adb', ['-s', serial, 'shell', 'getprop', prop], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 4000,
    }).trim();
  } catch {
    return '';
  }
}

function adbRefreshHz(serial: string): number {
  try {
    const out = execFileSync('adb', ['-s', serial, 'shell', 'dumpsys', 'display'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 4000,
      maxBuffer: 8 * 1024 * 1024,
    });
    const m = out.match(/renderFrameRate[=:\s]+([0-9.]+)|activeMode=.*fps=([0-9.]+)|refreshRate=([0-9.]+)/i);
    const val = Number(m?.[1] ?? m?.[2] ?? m?.[3] ?? 60);
    if (Number.isFinite(val) && val >= 50 && val <= 165) return Math.round(val);
  } catch {}
  return 60;
}

/**
 * Discovers connected physical Android devices via `adb devices -l`.
 * Honors `BENCH_ANDROID_SERIAL=<serial>` when explicitly specified.
 */
export function detectConnectedAndroidDevices(): ConnectedBenchDevice[] {
  try {
    const raw = execFileSync('adb', ['devices', '-l'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 15000,
    });
    const wantedSerial = process.env.BENCH_ANDROID_SERIAL?.trim();
    const allowEmu = process.env.BENCH_ALLOW_EMULATOR === '1';
    const out: ConnectedBenchDevice[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^(\S+)\s+device\b/);
      if (!m) continue;
      const serial = m[1];
      if (!allowEmu && serial.startsWith('emulator-')) continue;
      if (wantedSerial && serial !== wantedSerial) continue;
      const mfr = adbProp(serial, 'ro.product.manufacturer');
      const model = adbProp(serial, 'ro.product.model') || serial;
      const market =
        adbProp(serial, 'ro.product.marketname') ||
        adbProp(serial, 'ro.product.vendor.marketname') ||
        (model === 'SM-A185N' ? 'Galaxy A18' : model);
      const release = adbProp(serial, 'ro.build.version.release');
      const brandPrefix = mfr ? mfr[0].toUpperCase() + mfr.slice(1).toLowerCase() : '';
      const fullName =
        brandPrefix && !market.toLowerCase().startsWith(brandPrefix.toLowerCase())
          ? `${brandPrefix} ${market}`
          : market;
      out.push({
        targetName: slugTarget('android', market || model),
        deviceKey: slugKey(market || model),
        platform: 'android',
        deviceId: serial,
        name: fullName,
        model,
        os: `${release ? `Android ${release}, ` : ''}arm64-v8a Release`,
        refreshHz: adbRefreshHz(serial),
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** Auto-detects all physical iOS and Android devices currently attached to this computer. */
export function detectConnectedDevices(): ConnectedBenchDevice[] {
  return [...detectConnectedIosDevices(), ...detectConnectedAndroidDevices()];
}
