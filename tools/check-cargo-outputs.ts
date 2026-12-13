#!/usr/bin/env node
// Cargo output names that two builds in one run would share.
//   node tools/check-cargo-outputs.ts   (run by the rust stage of pnpm check)
//
// Cargo leaves `-C extra-filename` off a path package's lib when its crate types include cdylib or
// dylib, so the rlib is always deps/lib<name>.rlib. `cargo test --release` builds such a lib twice
// when the package also has a bin, example, bench or integration test: panic=unwind for the test
// harnesses, panic=abort (the release profile) for the binaries. Both copies write the same file
// (cargo warns "output filename collision", which `-q` hides), and whichever lands last is what
// the other copy's dependents read: "multiple different versions of crate `x` in the dependency
// graph" or undefined symbols, depending on timing. A change in timing (sccache hits, a warm
// target) turns it on and off, so it fails here from the manifests instead.
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const UNHASHED = new Set(['cdylib', 'dylib']);
const SECOND_BUILD = new Set(['bin', 'example', 'bench', 'test']);

/** Packages of `cargo metadata` output whose lib is unhashed and built a second time. */
export function outputCollisions(metadata) {
  const issues = [];
  for (const pkg of metadata.packages ?? []) {
    const lib = pkg.targets.find((t) => t.kind.some((k) => k === 'lib' || k === 'rlib' || UNHASHED.has(k)));
    if (!lib || !lib.crate_types.some((c) => UNHASHED.has(c))) continue;
    const others = pkg.targets.filter((t) => t !== lib && t.kind.some((k) => SECOND_BUILD.has(k)));
    if (!others.length) continue;
    issues.push({
      package: pkg.name,
      message:
        `${pkg.name}: the lib's crate-type [${lib.crate_types.join(', ')}] has no hash in its file name, and ` +
        `${others.map((t) => `${t.kind[0]} ${t.name}`).join(', ')} make cargo build it twice (panic=unwind and panic=abort) ` +
        `into the same deps/lib${lib.name.replaceAll('-', '_')}.rlib. Make the lib rlib only and build the cdylib with ` +
        '`cargo rustc --lib --crate-type cdylib`, or move the cdylib into a crate with no other targets.',
    });
  }
  return issues;
}

export function workspaceMetadata(manifest) {
  return JSON.parse(
    execFileSync(
      'cargo',
      ['metadata', '--format-version', '1', '--no-deps', '--offline', '--manifest-path', manifest],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 << 20 },
    ),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const issues = outputCollisions(workspaceMetadata(join(repo, 'native/rust/Cargo.toml')));
  for (const i of issues) console.error(`✗ ${i.message}`);
  if (issues.length) process.exit(1);
  console.log('cargo outputs: no lib shares its file name between two builds');
}
