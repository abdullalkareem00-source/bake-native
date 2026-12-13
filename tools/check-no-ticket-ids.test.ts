// node --test tools/check-no-ticket-ids.test.ts
// No tracker ids in the repository (tools/check-no-ticket-ids.ts): ids are found with their
// position, look-alikes are not, binaries are skipped, and the repository's own files pass.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'vitest';
import { fileURLToPath } from 'node:url';
import { checkFiles, findTicketIds, isBinary } from './check-no-ticket-ids.ts';

const script = fileURLToPath(new URL('./check-no-ticket-ids.ts', import.meta.url));
// Built from parts so this file does not match itself.
const id = (n) => ['OCT', String(n)].join('-');

test('ids are found with their line and column', () => {
  assert.deepEqual(findTicketIds(`// images (${id(40)})\nok\n${id(7)}: x, ${id(118)}`), [
    { line: 1, column: 12, match: id(40) },
    { line: 3, column: 1, match: id(7) },
    { line: 3, column: 11, match: id(118) },
  ]);
});

test('look-alikes are not ids', () => {
  const lookAlikes = ['OCT_TARGET', 'OCT-PATCHES.md', 'oct-40', 'OCT-', 'OCTAVE-3', 'OCT 40']; // bake-legacy-name
  for (const text of lookAlikes) {
    assert.deepEqual(findTicketIds(text), [], text);
  }
});

test('binary files are skipped', () => {
  assert.equal(isBinary(Buffer.from([0x89, 0x50, 0x00, 0x47])), true);
  assert.equal(isBinary(Buffer.from('text')), false);
  const dir = mkdtempSync(join(tmpdir(), 'bake-ids-'));
  writeFileSync(join(dir, 'a.bin'), Buffer.concat([Buffer.from([0]), Buffer.from(id(1))]));
  writeFileSync(join(dir, 'b.md'), `see ${id(2)}\n`);
  assert.deepEqual(checkFiles(['a.bin', 'b.md', 'missing.txt'], dir), [
    { file: 'b.md', line: 1, column: 5, match: id(2) },
  ]);
});

test('the CLI reports path:line:col and the fix, exit 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bake-ids-'));
  writeFileSync(join(dir, 'x.rs'), `fn a() {}\n// the grid (${id(51)})\n`);
  const r = spawnSync(process.execPath, [script, 'x.rs'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, new RegExp(`^x\\.rs:2:14: ${id(51)}$`, 'm'));
  assert.match(r.stderr, /never go into the repository/);
});

test('the repository has no tracker ids', () => {
  const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
