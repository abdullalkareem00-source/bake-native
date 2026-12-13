// pnpm test:core [doc::perf] — compare only successful runs of the same Rust unit workloads.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

const cargoBin = join(process.env.CARGO_HOME || join(homedir(), '.cargo'), 'bin');
const result = spawnSync(
  'cargo',
  [
    'test',
    '--manifest-path',
    'native/rust/Cargo.toml',
    '-p',
    'bake-core',
    '--lib',
    '--profile',
    'unit-perf',
    '--',
    '--show-output',
    '--test-threads=1',
    ...process.argv.slice(2),
  ],
  {
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'inherit'],
    env: { ...process.env, PATH: [process.env.PATH, cargoBin].join(delimiter) },
  },
);
if (result.error) throw result.error;
process.stdout.write(result.stdout);
if (result.status !== 0) process.exit(result.status ?? 1);

// Rust's Duration formatter chooses units per sample. Compare in nanoseconds.
const scale: Record<string, number> = { ns: 1, µs: 1e3, ms: 1e6, s: 1e9 };
const metrics = [...result.stdout.matchAll(/^(.+): median ([\d.]+)(ns|µs|ms|s)\/op$/gm)];
if (metrics.length) {
  const file = `.bake-check/core-unit-${process.platform}-${process.arch}.json`;
  const last: Record<string, number> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  console.log('Median time vs. previous local run (lower is better, informational only)');
  for (const [, name, value, unit] of metrics) {
    const ns = Number(value) * scale[unit];
    const delta = last[name] ? `${((ns / last[name] - 1) * 100).toFixed(1)}%` : 'baseline';
    console.log(`  ${name}  ${value}${unit}/op  ${delta}`);
    last[name] = ns;
  }
  mkdirSync('.bake-check', { recursive: true });
  writeFileSync(file, JSON.stringify(last, null, 2) + '\n');
}
