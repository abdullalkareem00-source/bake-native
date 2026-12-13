// The prebuilt Apple runtime an npm install brings: BakeNative.xcframework (BakeNativeKit for iOS and
// the iOS simulator, BakeNativeAppKit for macOS; the Rust core and Hermes inside), zipped in this
// host's toolchain package (compat.json "toolchain"[<host>].apple, <package>/apple/) with
// runtime.json, which says what it was built for. npm tarballs carry no symlinks and a macOS
// framework is made of them, hence the zip; pnpm keeps the package under a versioned path, hence
// the copy: `bake native link` unpacks it into the app, as a local Swift package at
// <app>/.bake/native/bakenative (name BakeNative, products BakeNativeKit and BakeNativeAppKit). The app's
// Xcode project / Package.swift and the generated BakeNativeAppModules package name that path. No
// remote binary target, no Swift package registry.
// A runtime that was not built for this @bake-native/core (another version, host protocol, Hermes
// bytecode or schema), or whose archive is not the one runtime.json names, is refused with the
// reason before anything is written.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { COMPAT, toolchainDir, toolchainFor, type Compat } from './compat.js';

/** The runtime's files in the toolchain package's apple/ directory. */
export const APPLE_RUNTIME_ARCHIVE = 'BakeNative.xcframework.zip';
export const APPLE_RUNTIME_STAMP = 'runtime.json';
/** Where the runtime is unpacked in an app, relative to its root. */
export const APPLE_RUNTIME_DIR = '.bake/native/bakenative';

/** runtime.json: what the archive next to it was built for (tools/release/build-apple-runtime.ts). */
export interface AppleRuntimeStamp {
  '@bake-native/core': string;
  runtime: { version: string; series: string };
  hostProtocol: number;
  hermes: { commit: string; bytecode: number };
  schemaDigest: string;
  batchDigest: string;
  /** The archive's file name and SHA-256. */
  archive: string;
  sha256: string;
  /** xcframework slice → the framework (Swift module) in it. */
  slices: Record<string, string>;
}

/** An Apple runtime on disk: the toolchain package's apple/ directory. */
export interface AppleRuntime {
  dir: string;
  stamp: AppleRuntimeStamp;
  /** The package it came with, when it has a package.json above it. */
  package: { name: string; version: string } | null;
}

/** The slices every runtime has: their Swift module is what a host app imports. */
export const APPLE_RUNTIME_SLICES: Record<string, string> = {
  'ios-arm64': 'BakeNativeKit',
  'ios-arm64-simulator': 'BakeNativeKit',
};

/** The reasons a runtime is not this table's; [] when it is. */
export function appleRuntimeIssues(table: Compat, runtime: Pick<AppleRuntime, 'stamp' | 'package'>): string[] {
  const v = table['@bake-native/core'];
  const { stamp, package: pkg } = runtime;
  const issues: string[] = [];
  if (pkg && pkg.version !== v)
    issues.push(
      `it comes from ${pkg.name} ${pkg.version}, but @bake-native/core is ${v}: the two are released together. Install ${pkg.name}@${v}.`,
    );
  if (stamp['@bake-native/core'] !== v)
    issues.push(`it was built for @bake-native/core ${stamp['@bake-native/core']}, not ${v}`);
  if (stamp.runtime?.version !== table.runtime.version || stamp.runtime?.series !== table.runtime.series)
    issues.push(
      `it is runtime ${stamp.runtime?.version} (series ${stamp.runtime?.series}); @bake-native/core ${v} builds bundles for runtime ${table.runtime.version} (series ${table.runtime.series})`,
    );
  if (stamp.hostProtocol !== table.hostProtocol)
    issues.push(
      `it understands host protocol ${stamp.hostProtocol}; @bake-native/core ${v} writes ${table.hostProtocol}`,
    );
  if (stamp.hermes?.bytecode !== table.hermes.bytecode)
    issues.push(
      `its Hermes runs bytecode v${stamp.hermes?.bytecode}; @bake-native/core ${v} compiles app.hbc to v${table.hermes.bytecode}`,
    );
  if (stamp.schemaDigest !== table.schemaDigest)
    issues.push(`it has host schema ${stamp.schemaDigest}; @bake-native/core ${v} has ${table.schemaDigest}`);
  if (stamp.batchDigest !== table.batchDigest)
    issues.push(
      `it reads renderer batch schema ${stamp.batchDigest}; @bake-native/core ${v} writes ${table.batchDigest}`,
    );
  for (const [slice, module] of Object.entries(APPLE_RUNTIME_SLICES))
    if (stamp.slices?.[slice] !== module) issues.push(`it has no ${slice} slice with ${module}.framework`);
  return issues;
}

const checkoutHint =
  'Or build against a BakeNative source checkout: bake native link --bakenative <checkout> (docs: installation#build-from-source).';

/** Why this host has no installed Apple runtime, and what to do instead. */
function missingReason(): string {
  const v = COMPAT['@bake-native/core'];
  const key = `${process.platform}-${process.arch}`;
  const entry = toolchainFor();
  const hosts = Object.entries(COMPAT.toolchain)
    .filter(([, t]) => t.apple?.length)
    .map(([k]) => k);
  if (!entry?.apple?.length)
    return `bake-native ${v} ships the prebuilt Apple runtime for ${hosts.join(', ') || 'no host'} only, and this is ${key}. ${checkoutHint}`;
  if (!toolchainDir())
    return (
      `${entry.package}@${v} is not installed: bake-native brings it as an optional dependency, which ` +
      `--no-optional / --omit=optional or a lockfile made on another platform leaves out. Reinstall ` +
      `bake-native with optional dependencies (npm install --include=optional). ${checkoutHint}`
    );
  return `${entry.package} is installed without apple/${APPLE_RUNTIME_ARCHIVE} and apple/${APPLE_RUNTIME_STAMP} (a broken install, or a version before the Apple runtime shipped): reinstall bake-native. ${checkoutHint}`;
}

/** The runtime in `dir` (a toolchain package's apple/ directory); throws when it is not one. */
export function readAppleRuntime(dir: string): AppleRuntime {
  const file = join(dir, APPLE_RUNTIME_STAMP);
  let stamp: AppleRuntimeStamp;
  try {
    stamp = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(
      `the Apple runtime's ${file} cannot be read (${(e as Error).message}): reinstall bake-native`,
    );
  }
  let pkg: AppleRuntime['package'] = null;
  try {
    const { name, version } = JSON.parse(readFileSync(join(dirname(dir), 'package.json'), 'utf8'));
    if (typeof name === 'string' && typeof version === 'string') pkg = { name, version };
  } catch {}
  return { dir, stamp, package: pkg };
}

/** This host's installed Apple runtime (its toolchain package's apple/); throws with the reason
 *  and the fix when there is none. */
export function installedAppleRuntime(): AppleRuntime {
  const dir = toolchainDir();
  const apple = dir && toolchainFor()?.apple?.length ? join(dir, 'apple') : null;
  if (!apple || !existsSync(join(apple, APPLE_RUNTIME_ARCHIVE)) || !existsSync(join(apple, APPLE_RUNTIME_STAMP)))
    throw new Error(`the prebuilt Apple runtime is not available: ${missingReason()}`);
  return readAppleRuntime(apple);
}

/** Throws one error naming every mismatch between a runtime and the version table. */
export function assertAppleRuntime(runtime: AppleRuntime, table: Compat = COMPAT) {
  const issues = appleRuntimeIssues(table, runtime);
  if (issues.length)
    throw new Error(
      `the Apple runtime in ${runtime.dir} does not match @bake-native/core ${table['@bake-native/core']}'s version table ` +
        `(@bake-native/core/compat.json):\n  ${issues.join('\n  ')}\nReinstall bake-native so both come from one release. ${checkoutHint}`,
    );
}

/** Deployment targets: keep equal to the root Package.swift and xcframework.ts (IOS_MIN, MACOS_MIN). */
const PLATFORMS = '.macOS("14.0"), .iOS("16.0")';

/** Package.swift of the unpacked runtime: the package the app and BakeNativeAppModules depend on by
 *  path, with the products an BakeNative checkout gives the same names. */
export function appleRuntimePackageSwift(stamp: AppleRuntimeStamp): string {
  const products = [...new Set(Object.values(APPLE_RUNTIME_SLICES))];
  return `// swift-tools-version: 5.9
// BakeNative ${stamp['@bake-native/core']}: the prebuilt Apple runtime (BakeNative.xcframework: ${Object.entries(
    APPLE_RUNTIME_SLICES,
  )
    .map(([slice, module]) => `${module} for ${slice}`)
    .join(', ')}).
// Unpacked by \`bake native link\` from the installed @bake-native/core toolchain package. Do not edit:
// the next build writes it again.
import PackageDescription

let package = Package(
  name: "BakeNative",
  platforms: [${PLATFORMS}],
  products: [
${products.map((p) => `    .library(name: "${p}", targets: ["BakeNative"]),`).join('\n')}
  ],
  targets: [
    .binaryTarget(name: "BakeNative", path: "BakeNative.xcframework"),
  ]
)
`;
}

const sha256 = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

/**
 * Unpacks `runtime` into <root>/.bake/native/bakenative as the local Swift package `BakeNative`, after
 * checking it against the version table and its archive against runtime.json. An unpacked copy
 * of the same archive is left untouched (no file changes, so Xcode and SwiftPM do not rebuild).
 * Returns { dir, written }.
 */
export function materializeAppleRuntime(
  root: string,
  runtime: AppleRuntime = installedAppleRuntime(),
  table: Compat = COMPAT,
) {
  assertAppleRuntime(runtime, table);
  const dir = join(root, APPLE_RUNTIME_DIR);
  const marker = join(dir, APPLE_RUNTIME_STAMP);
  const manifest = appleRuntimePackageSwift(runtime.stamp);
  const want = JSON.stringify(runtime.stamp, null, 2) + '\n';
  const same = (file: string, text: string) => existsSync(file) && readFileSync(file, 'utf8') === text;
  if (
    same(marker, want) &&
    same(join(dir, 'Package.swift'), manifest) &&
    existsSync(join(dir, 'BakeNative.xcframework/Info.plist'))
  )
    return { dir, written: false };
  if (process.platform !== 'darwin')
    throw new Error('the Apple runtime is unpacked with ditto: build iOS and macOS hosts on macOS');
  const archive = join(runtime.dir, APPLE_RUNTIME_ARCHIVE);
  const digest = sha256(archive);
  if (digest !== runtime.stamp.sha256)
    throw new Error(
      `${archive} is not the archive its ${APPLE_RUNTIME_STAMP} names (SHA-256 ${digest}, expected ${runtime.stamp.sha256}): a broken install. Reinstall @bake-native/core.`,
    );
  // Unpacked next to its place, then moved in: a build that is interrupted leaves no half runtime.
  const tmp = `${dir}.${process.pid}.tmp`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  try {
    execFileSync('ditto', ['-x', '-k', archive, tmp], { stdio: ['ignore', 'pipe', 'pipe'] });
    if (!existsSync(join(tmp, 'BakeNative.xcframework/Info.plist')))
      throw new Error(`${archive} has no BakeNative.xcframework at its root`);
    writeFileSync(join(tmp, 'Package.swift'), manifest);
    writeFileSync(join(tmp, APPLE_RUNTIME_STAMP), want);
    rmSync(dir, { recursive: true, force: true });
    renameSync(tmp, dir);
  } catch (e) {
    rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
  return { dir, written: true };
}
