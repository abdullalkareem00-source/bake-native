#!/usr/bin/env node
/**
 * Deterministic SHA-256 build & device-install fingerprint cache for `benchmarks/`.
 *
 * Stored in `benchmarks/.cache/fingerprints.json` (gitignored):
 *   - `builds[armKey]`: `{ fingerprint, artifactPath, bundleId, builtAt }`
 *   - `installed[deviceId][bundleId]`: `{ fingerprint, installedAt }`
 *
 * When a build fingerprint matches and `artifactPath` still exists on disk, `prepare.ts`
 * reuses the existing binary without rebuilding. When `installed[deviceId][bundleId]` also
 * matches AND the app is confirmed present on the connected phone, install is skipped too.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(__dirname, '..');
export const CACHE_DIR = resolve(REPO, 'benchmarks/.cache');
export const FINGERPRINT_FILE = resolve(CACHE_DIR, 'fingerprints.json');

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.bake',
  '.cache',
  'dist',
  'build',
  'target',
  'Pods',
  'DerivedData',
  '.nitro',
  'BakeBenchIOS.xcodeproj',
  'BenchAssets',
]);

function collectFiles(root, out) {
  if (!existsSync(root)) return;
  const st = statSync(root);
  if (st.isFile()) {
    out.push(root);
    return;
  }
  if (!st.isDirectory()) return;
  const entries = readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) {
    if (IGNORED_DIRS.has(e.name)) continue;
    collectFiles(resolve(root, e.name), out);
  }
}

/**
 * Computes a deterministic SHA-256 fingerprint over all files/directories plus extra metadata.
 */
export function computeFingerprint({ files = [], dirs = [], extra = {} }) {
  const hash = createHash('sha256');
  const all = [];
  for (const f of files) {
    const abs = resolve(REPO, f);
    if (existsSync(abs) && statSync(abs).isFile()) all.push(abs);
  }
  for (const d of dirs) {
    collectFiles(resolve(REPO, d), all);
  }
  const uniqueSorted = [...new Set(all)].sort();
  for (const abs of uniqueSorted) {
    const rel = relative(REPO, abs).replaceAll('\\', '/');
    hash.update(`FILE:${rel}\0`);
    hash.update(readFileSync(abs));
    hash.update('\0');
  }
  hash.update(`EXTRA:${JSON.stringify(extra, Object.keys(extra).sort())}\0`);
  return hash.digest('hex');
}

export function loadFingerprintCache(cachePath = FINGERPRINT_FILE) {
  if (!existsSync(cachePath)) {
    return { schemaVersion: 1, builds: {}, installed: {} };
  }
  try {
    const parsed = JSON.parse(readFileSync(cachePath, 'utf8'));
    return {
      schemaVersion: 1,
      builds: parsed.builds ?? {},
      installed: parsed.installed ?? {},
    };
  } catch {
    return { schemaVersion: 1, builds: {}, installed: {} };
  }
}

export function saveFingerprintCache(cache, cachePath = FINGERPRINT_FILE) {
  mkdirSync(dirname(cachePath), { recursive: true });
  const tmp = `${cachePath}.tmp.${process.pid}`;
  writeFileSync(tmp, JSON.stringify(cache, null, 2) + '\n', 'utf8');
  renameSync(tmp, cachePath);
}

export function isBuildUpToDate(cache, armKey, fingerprint, artifactPath) {
  const entry = cache.builds?.[armKey];
  if (!entry) return false;
  if (entry.fingerprint !== fingerprint) return false;
  return existsSync(artifactPath);
}

export function isInstallUpToDate(cache, deviceId, bundleId, fingerprint, installedOnDeviceSet) {
  const entry = cache.installed?.[deviceId]?.[bundleId];
  if (!entry || entry.fingerprint !== fingerprint) return false;
  if (installedOnDeviceSet && !installedOnDeviceSet.has(bundleId)) return false;
  return true;
}

export function recordBuild(cache, armKey, { fingerprint, artifactPath, bundleId }) {
  cache.builds[armKey] = {
    fingerprint,
    artifactPath,
    bundleId,
    builtAt: new Date().toISOString(),
  };
}

export function recordInstall(cache, deviceId, bundleId, fingerprint) {
  cache.installed[deviceId] ??= {};
  cache.installed[deviceId][bundleId] = {
    fingerprint,
    installedAt: new Date().toISOString(),
  };
}

function runSelftest() {
  const fp1 = computeFingerprint({
    files: ['benchmarks/render-results.ts'],
    extra: { platform: 'ios', count: 100 },
  });
  const fp2 = computeFingerprint({
    files: ['benchmarks/render-results.ts'],
    extra: { count: 100, platform: 'ios' },
  });
  const fp3 = computeFingerprint({
    files: ['benchmarks/render-results.ts'],
    extra: { platform: 'ios', count: 200 },
  });
  assert.equal(fp1, fp2, 'fingerprint must be key-order deterministic');
  assert.notEqual(fp1, fp3, 'fingerprint must change when workload params change');

  const cache = { schemaVersion: 1, builds: {}, installed: {} };
  recordBuild(cache, 'ios:bn', {
    fingerprint: fp1,
    artifactPath: resolve(REPO, 'benchmarks/render-results.ts'),
    bundleId: 'dev.test',
  });
  assert.equal(isBuildUpToDate(cache, 'ios:bn', fp1, resolve(REPO, 'benchmarks/render-results.ts')), true);
  assert.equal(isBuildUpToDate(cache, 'ios:bn', fp3, resolve(REPO, 'benchmarks/render-results.ts')), false);

  recordInstall(cache, 'dev1', 'dev.test', fp1);
  assert.equal(isInstallUpToDate(cache, 'dev1', 'dev.test', fp1, new Set(['dev.test'])), true);
  assert.equal(isInstallUpToDate(cache, 'dev1', 'dev.test', fp1, new Set()), false);
  assert.equal(isInstallUpToDate(cache, 'dev1', 'dev.test', fp3, new Set(['dev.test'])), false);
  console.log('fingerprint selftest passed');
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))
) {
  if (process.argv.includes('--selftest')) {
    runSelftest();
  } else {
    const cache = loadFingerprintCache();
    console.log(JSON.stringify(cache, null, 2));
  }
}
