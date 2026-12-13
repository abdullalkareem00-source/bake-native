#!/usr/bin/env node
// Builds only the Hermes compiler (hermesc) for this host, from the Hermes commit in the version
// table (packages/core/compat.json, equal to Plugins/BuildHermes/plugin.swift's pin):
//   node tools/build-hermes/hermesc.ts [--out <dir>] [--build-root <dir>] [--src <hermes checkout>] [--jobs <n>]
// Writes <out>/hermesc[.exe] (default native/hermes/artifacts/hermesc/<platform>-<arch>) and checks
// that it reports the table's HBC bytecode version. The release workflow runs it on each runner
// for the @bake-native/toolchain-<platform>-<arch> packages; `pnpm hermes` stays the full build (VM,
// bridge, xcframeworks) for developing the runtime.
// Needs git, cmake, ninja and Python 3; on Windows an MSVC environment (cl, link on PATH).
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, chmodSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { cpus } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const compat = JSON.parse(readFileSync(join(repo, 'packages/core/compat.json'), 'utf8'));
const key = `${process.platform}-${process.arch}`;
const { values } = parseArgs({
  options: {
    out: { type: 'string', default: join(repo, 'native/hermes/artifacts/hermesc', key) },
    'build-root': { type: 'string', default: process.env.BAKE_HERMES_BUILD_ROOT || join(repo, 'vendor') },
    src: { type: 'string' },
    jobs: { type: 'string', default: String(cpus().length) },
  },
});
const win = process.platform === 'win32';
const exe = win ? 'hermesc.exe' : 'hermesc';
const sha = compat.hermes.commit;
// --src: an existing checkout at the pinned commit (read only: never fetched or checked out).
const src = values.src ? resolve(values.src) : join(values['build-root'], 'hermes');
const build = join(values['build-root'], 'build', `hermesc-${key}`);

const run = (cmd, args, opts = {}) => {
  console.log(`+ ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) throw new Error(`${cmd} failed (${r.error?.message ?? `exit ${r.status}`})`);
};
const capture = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};

for (const tool of ['git', 'cmake', 'ninja', ...(win ? ['cl'] : [])]) {
  if (spawnSync(win ? 'where' : 'which', [tool], { stdio: 'ignore' }).status !== 0)
    throw new Error(`${tool} not found on PATH${win ? ' (run from an MSVC developer environment)' : ''}`);
}

// 1. Hermes source at the pinned commit.
mkdirSync(values['build-root'], { recursive: true });
if (values.src) {
  const head = capture('git', ['-C', src, 'rev-parse', 'HEAD']);
  if (head !== sha) throw new Error(`--src ${src} is at ${head || '(not a git checkout)'}, not the pinned ${sha}`);
} else if (!existsSync(join(src, '.git'))) {
  run('git', ['init', '-q', src]);
  run('git', ['-C', src, 'remote', 'add', 'origin', 'https://github.com/facebook/hermes.git']);
}
if (!values.src && capture('git', ['-C', src, 'rev-parse', 'HEAD']) !== sha) {
  run('git', ['-C', src, 'fetch', '-q', '--depth', '1', 'origin', sha]);
  run('git', ['-C', src, '-c', 'core.autocrlf=false', 'checkout', '-q', '--detach', 'FETCH_HEAD']);
}
const release = JSON.parse(readFileSync(join(src, 'npm/hermes-compiler/package.json'), 'utf8')).version;

// 2. Configure + build the hermesc target only. Flags follow windows.ps1 / plugin.swift (no Intl,
// debugger, NAPI or tests: none of them changes the compiler's output).
const flags = [
  '-G',
  'Ninja',
  '-S',
  src,
  '-B',
  build,
  '-DCMAKE_BUILD_TYPE=MinSizeRel',
  '-DHERMES_ENABLE_DEBUGGER=OFF',
  '-DHERMES_ENABLE_INTL=OFF',
  '-DHERMES_ENABLE_NAPI=OFF',
  '-DHERMES_ENABLE_TEST_SUITE=OFF',
  '-DHERMES_ENABLE_LIBFUZZER=OFF',
  '-DHERMES_ENABLE_FUZZILLI=OFF',
  '-DHERMES_BUILD_SHARED_JSI=OFF',
  `-DHERMES_RELEASE_VERSION=${release}`,
];
if (win) {
  // Hermes sources are UTF-8: without /utf-8, cl reads them in the system code page.
  flags.push('-DCMAKE_C_FLAGS=/DWIN32 /D_WINDOWS /utf-8', '-DCMAKE_CXX_FLAGS=/DWIN32 /D_WINDOWS /EHsc /utf-8');
  // A static CRT: hermesc.exe runs without the VC++ redistributable.
  flags.push('-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded', '-DCMAKE_POLICY_DEFAULT_CMP0091=NEW');
}
if (process.platform === 'linux') flags.push('-DCMAKE_EXE_LINKER_FLAGS=-static-libstdc++ -static-libgcc');
if (process.platform === 'darwin') flags.push('-DCMAKE_OSX_DEPLOYMENT_TARGET=13.0');
const python = process.env.BAKE_PYTHON;
if (python) flags.push(`-DPython_EXECUTABLE=${python}`);
run('cmake', flags);
run('cmake', ['--build', build, '--target', 'hermesc', '-j', values.jobs]);

// 3. Copy out and check the bytecode version against the table.
const built = join(build, 'bin', exe);
mkdirSync(values.out, { recursive: true });
const out = join(values.out, exe);
copyFileSync(built, out);
chmodSync(out, 0o755);
const version = capture(out, ['-version']);
const bytecode = Number(version.match(/HBC bytecode version:\s*(\d+)/)?.[1]);
if (bytecode !== compat.hermes.bytecode)
  throw new Error(`${out} reports HBC bytecode v${bytecode}; compat.json says v${compat.hermes.bytecode} for ${sha}`);
console.log(`hermesc ${release} (${sha.slice(0, 12)}, HBC v${bytecode}) -> ${out} (${statSync(out).size} bytes)`);
