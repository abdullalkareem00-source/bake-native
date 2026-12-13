// Probe's shared scenarios (tests/native-specs/Probe.scenarios.json) on the web implementation,
// through the generated glue (tests/native-specs/generated/ProbeSpec.js): the same file the Apple
// host (BakeNativeScenarios) and the Rust hosts (run_scenarios) run.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { NativeModuleRegistry, registerWebModule } from './native.js';
import { runScenarios } from './native-scenarios.js';
import '../../../tests/native-specs/generated/ProbeSpec.js';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const read = (f) => JSON.parse(readFileSync(join(repo, 'tests/native-specs', f), 'utf8'));
const SHAPES = new Set(['circle', 'square', 'not-a-shape']);
const fail = (code, message) => Object.assign(new Error(message), { code });

registerWebModule('Probe', {
  version: '1.2',
  add: (a, b) => a + (b ?? 1),
  count: (items) => items.length,
  move: (p, dx) => ({ ...p, x: p.x + dx }),
  echo: (d) => d,
  find: (name) => {
    if (name == null) return null;
    if (!SHAPES.has(name)) throw fail('E_PROBE', `no shape ${name}`);
    return name;
  },
  ping: () => {},
  later: async (ms, value) => value,
  fail: async (code) => {
    throw fail(code, 'failed on purpose');
  },
  apply: (change) => change,
  replay: (log) => log,
});

const Probe = NativeModuleRegistry.getEnforcing<Record<string, any>>('Probe');

test('Probe.scenarios.json and the shared argument errors on the web', async () => {
  assert.deepEqual(await runScenarios(Probe, read('Probe.scenarios.json')), []);
  assert.deepEqual(await runScenarios(Probe, read('argument-errors.json')), []);
});

test('the runner reports what differs', async () => {
  const failures = await runScenarios(Probe, {
    cases: [
      { call: 'add', args: [2], returns: 4 },
      { call: 'add', args: ['x'], ok: true },
      { call: 'find', args: ['circle'], code: 'E_PROBE' },
    ],
  });
  assert.deepEqual(failures, [
    'add([2]): returned 3, expected 4',
    'add(["x"]): expected to be taken, got E_ARGUMENT "Probe.add: argument 0: expected number, got string "x""',
    'find(["circle"]): expected E_PROBE, was taken',
  ]);
  await assert.rejects(runScenarios(Probe, {}), /a "cases" array/);
});
