#!/usr/bin/env node
// Builds the prebuilt Apple runtime of a toolchain package (packages/core/compat.json
// "toolchain"[<platform>-<arch>].apple; macOS on Apple silicon):
//   node tools/release/build-apple-runtime.ts [--out <dir>] [--work <dir>]
// Writes into <out> (default out/toolchain/<platform>-<arch>, next to the host's tools):
//   BakeNative.xcframework.zip   BakeNative.xcframework (tools/build-xcframework: BakeNativeKit for iOS
//                             and the iOS simulator, BakeNativeAppKit for macOS, the Rust core and
//                             Hermes linked in), zipped with ditto: a macOS framework is made of
//                             symlinks, which an npm tarball does not carry
//   runtime.json              what it was built for (the version table's @bake-native/core, runtime,
//                             host protocol, Hermes, schema digests), the archive's SHA-256 and
//                             its slices
// tools/release/stage-toolchain.ts <key> <out> then copies both into the package's apple/ and
// checks them; `bake native link` unpacks the archive into an app as the local Swift package
// BakeNative and refuses one that does not match its version table
// (packages/core/src/apple-runtime.ts). Nothing is uploaded: the runtime ships inside the
// npm package, with no remote binary target and no Swift package registry.
// Needs the static Hermes of every slice (`pnpm hermes`: native/hermes/artifacts/static/
// {macosx,iphoneos,iphonesimulator}/libhermes.a) and the Rust targets aarch64-apple-darwin,
// aarch64-apple-ios and aarch64-apple-ios-sim. <work> (default dist/xcframework, as
// `pnpm xcframework`) keeps the built xcframework, reused while its inputs are the same.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { run } from '../../packages/cli/src/xcframework.ts';
import { DEFAULT_OUT, buildRuntime } from '../build-xcframework/build.ts';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const compat = JSON.parse(readFileSync(join(repo, 'packages/core/compat.json'), 'utf8'));
const key = `${process.platform}-${process.arch}`;
const files = compat.toolchain[key]?.apple;
if (!files?.length)
  throw new Error(
    `compat.json has no Apple runtime for ${key} (only ${
      Object.entries<any>(compat.toolchain)
        .filter(([, t]) => t.apple?.length)
        .map(([k]) => k)
        .join(', ') || 'no host'
    })`,
  );
const [archiveName, stampName] = files;
const { values } = parseArgs({
  options: {
    out: { type: 'string', default: join(repo, 'out/toolchain', key) },
    work: { type: 'string', default: DEFAULT_OUT },
  },
});
const out = resolve(values.out);
mkdirSync(out, { recursive: true });

const xcframework = await buildRuntime({ out: resolve(values.work) });
// The frameworks of each slice: <slice>/<Module>.framework.
const slices = Object.fromEntries(
  readdirSync(xcframework, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => [
      e.name,
      readdirSync(join(xcframework, e.name))
        .find((f) => f.endsWith('.framework'))
        ?.replace(/\.framework$/, ''),
    ])
    .filter(([, module]) => module)
    .sort(([a], [b]) => (a < b ? -1 : 1)),
);
// The files and their symlinks only: no resource forks, extended attributes or quarantine flags
// of the machine that built it (they would come back on the app's copy).
const archive = join(out, archiveName);
rmSync(archive, { force: true });
await run('ditto', ['-c', '-k', '--norsrc', '--noextattr', '--noqtn', '--noacl', '--keepParent', xcframework, archive]);
const stamp = {
  '@bake-native/core': compat['@bake-native/core'],
  runtime: compat.runtime,
  hostProtocol: compat.hostProtocol,
  hermes: compat.hermes,
  schemaDigest: compat.schemaDigest,
  batchDigest: compat.batchDigest,
  archive: archiveName,
  sha256: createHash('sha256').update(readFileSync(archive)).digest('hex'),
  slices,
};
writeFileSync(join(out, stampName), JSON.stringify(stamp, null, 2) + '\n');
if (!existsSync(archive)) throw new Error(`${archive} was not written`);
console.log(
  `✓ ${archiveName} (${statSync(archive).size} bytes, sha256 ${stamp.sha256.slice(0, 16)}…) + ${stampName}: @bake-native/core ${stamp['@bake-native/core']}, ` +
    `${Object.entries(slices)
      .map(([slice, module]) => `${slice} ${module}`)
      .join(', ')} -> ${out}`,
);
