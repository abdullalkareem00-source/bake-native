/**
 * Cross-platform physical-device screen recorder for BakeNative benchmarks.
 *
 * - iOS: macOS CoreMediaIO USB capture (`benchmarks/video/record-ios-device.swift`, 60 fps).
 * - Android: uses `adb shell screenrecord --bit-rate 8000000 --time-limit <sec>` and pulls MP4.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(__dirname, '../..');
const SWIFT_SRC = resolve(__dirname, 'record-ios-device.swift');
const SWIFT_BIN = resolve(REPO, 'benchmarks/.cache/record-ios-device');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function ensureIosRecorderBinary() {
  mkdirSync(dirname(SWIFT_BIN), { recursive: true });
  const needsBuild = !existsSync(SWIFT_BIN) || statSync(SWIFT_BIN).mtimeMs < statSync(SWIFT_SRC).mtimeMs;
  if (needsBuild) {
    execFileSync('swiftc', ['-O', SWIFT_SRC, '-o', SWIFT_BIN], { stdio: ['ignore', 'pipe', 'pipe'] });
  }
  return SWIFT_BIN;
}

/**
 * Checks whether the selected iPhone is attached over USB for CoreMediaIO.
 */
export function probeIosRecordingSupport(deviceId) {
  if (process.platform !== 'darwin') {
    return { available: false, reason: 'iOS screen recording requires macOS' };
  }
  const json = resolve(tmpdir(), `bench-usb-${process.pid}-${Date.now()}.json`);
  try {
    execFileSync('xcrun', ['devicectl', 'list', 'devices', '--json-output', json], {
      stdio: 'ignore',
      timeout: 8000,
    });
    const devices = JSON.parse(readFileSync(json, 'utf8')).result.devices;
    const isWired = (device) =>
      device.hardwareProperties?.platform === 'iOS' && device.connectionProperties?.transportType === 'wired';
    const wired = devices.filter(isWired);
    if (wired.some((device) => device.hardwareProperties.udid === deviceId)) {
      return { available: true, singleWiredDevice: wired.length === 1 };
    }
  } catch {
    // The caller gets the same actionable USB error if CoreDevice is unavailable.
  } finally {
    rmSync(json, { force: true });
  }
  return {
    available: false,
    reason: `iPhone (${deviceId}) is connected over Wi-Fi; plug it in via USB to enable 60 fps CoreMediaIO video recording`,
  };
}

/**
 * Records a physical iOS device screen for `durationSec` seconds.
 * Calls `onRecordingReady()` the instant Frame 1 is captured so the caller can trigger app launch.
 */
export async function recordIosClip({ deviceId, singleWiredDevice, outMp4, durationSec, onRecordingReady }) {
  mkdirSync(dirname(outMp4), { recursive: true });
  const bin = ensureIosRecorderBinary();

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    rmSync(outMp4, { force: true });
    let readyFired = false;
    try {
      return await new Promise((resolveRec, rejectRec) => {
        const child = spawn(bin, [outMp4, String(durationSec), deviceId, singleWiredDevice ? '1' : '0'], {
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stderr = '';
        let recordStartMs = Date.now();

        const fireReady = async () => {
          if (readyFired) return;
          readyFired = true;
          recordStartMs = Date.now();
          if (onRecordingReady) {
            try {
              await onRecordingReady({ recordStartMs });
            } catch (err) {
              try {
                child.kill('SIGTERM');
              } catch {}
              rejectRec(err);
            }
          }
        };

        child.stdout.on('data', (chunk) => {
          const text = chunk.toString('utf8');
          if (text.includes('RECORDING')) {
            void fireReady();
          }
        });
        child.stderr.on('data', (chunk) => {
          stderr += chunk.toString('utf8');
        });
        child.on('error', rejectRec);
        child.on('close', (code) => {
          if (code !== 0 || !existsSync(outMp4) || statSync(outMp4).size < 1024) {
            rejectRec(
              new Error(
                `iOS screen recording failed (exit ${code}): ${stderr.trim() || 'connect iPhone via USB and unlock screen'}`,
              ),
            );
            return;
          }
          resolveRec({ path: outMp4, recordStartMs, durationSec });
        });
      });
    } catch (err) {
      lastErr = err;
      if (attempt < 3 && !readyFired) {
        await sleep(1500);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

/**
 * Records a physical Android device screen via `adb shell screenrecord` for `durationSec` seconds.
 * Uses `--time-limit` so the MP4 container always finalizes cleanly on both Windows and macOS.
 */
export async function recordAndroidClip({ serial, outMp4, durationSec, bitRate = 8_000_000, onRecordingReady }) {
  mkdirSync(dirname(outMp4), { recursive: true });
  rmSync(outMp4, { force: true });

  const remotePath = `/sdcard/bn-bench-rec-${Date.now()}.mp4`;
  // Ensure screen is awake before recording.
  try {
    execFileSync('adb', ['-s', serial, 'shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], { stdio: 'ignore' });
    execFileSync('adb', ['-s', serial, 'shell', 'wm', 'dismiss-keyguard'], { stdio: 'ignore' });
  } catch {}

  const limit = Math.max(2, Math.ceil(durationSec));
  const rec = spawn(
    'adb',
    ['-s', serial, 'shell', 'screenrecord', '--bit-rate', String(bitRate), '--time-limit', String(limit), remotePath],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  let stderr = '';
  rec.stderr.on('data', (c) => {
    stderr += c.toString('utf8');
  });

  const exited = new Promise((resolveExit, rejectExit) => {
    rec.on('error', rejectExit);
    rec.on('close', (code) => resolveExit(code ?? 0));
  });

  void exited.catch(() => {});
  try {
    // Give Android MediaCodec time to emit the first frame before launching.
    await sleep(350);
    const recordStartMs = Date.now();
    if (onRecordingReady) await onRecordingReady({ recordStartMs });

    const exitCode = await exited;
    if (exitCode !== 0) throw new Error(`Android screenrecord failed (exit ${exitCode}): ${stderr.trim()}`);
    execFileSync('adb', ['-s', serial, 'pull', remotePath, outMp4], {
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30_000,
    });
    if (!existsSync(outMp4) || statSync(outMp4).size < 1024) {
      throw new Error('Android screenrecord produced an empty recording');
    }
    return { path: outMp4, recordStartMs, durationSec: limit };
  } finally {
    // screenrecord is bounded by --time-limit. Wait before deleting its remote file.
    await exited.catch(() => {});
    try {
      execFileSync('adb', ['-s', serial, 'shell', 'rm', '-f', remotePath], { stdio: 'ignore', timeout: 5000 });
    } catch {}
  }
}
