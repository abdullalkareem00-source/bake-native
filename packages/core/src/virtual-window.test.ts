// The List slot formula, pinned for every host. `BAKE_WRITE_VECTORS=1` rewrites
// the vector file from virtual-window.js (the source of truth); otherwise it must match.
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { virtualFirst, virtualLast, virtualPool, virtualSlotRow } from './virtual-window.js';

const file = fileURLToPath(new URL('../../../native/rust/schema/tests/virtual_list_vectors.json', import.meta.url));

function vectors() {
  const out = [];
  const lists = [
    { itemHeight: 64, count: 5000, pool: 43, overscan: 1, top: 312.5, height: 844 },
    { itemHeight: 64, count: 30, pool: 43, overscan: 1, top: 0, height: 844 },
    { itemHeight: 44.5, count: 1000, pool: 12, overscan: 0.5, top: 1000, height: 300 },
    { itemHeight: 100, count: 200, pool: 20, overscan: 1, top: 50, height: 0 },
  ];
  const ys = [0, 1, 100, 311.5, 312.5, 1155.5, 1156.5, 2000, 5000.25, 12345.75, 24000, 99999, 318500, 320000];
  for (const l of lists) {
    for (const y of ys) {
      const first = virtualFirst(y, l.top, l.height, l.itemHeight, l.overscan, l.count, l.pool);
      const rows = [];
      for (let s = 0; s < l.pool; s++) {
        const i = virtualSlotRow(first, s, l.pool);
        rows.push(i < l.count ? i : -1);
      }
      // The window's end and the pool a list of this shape grows to (from none).
      const last = virtualLast(y, l.top, l.height, l.itemHeight, l.overscan, l.count);
      const pool = virtualPool(l.height, l.itemHeight, l.overscan, 0);
      out.push({ ...l, scrollY: y, first, rows, last, minPool: pool });
    }
  }
  return out;
}

test('virtual-window vectors', () => {
  const v = vectors();
  if (process.env.BAKE_WRITE_VECTORS) writeFileSync(file, JSON.stringify(v, null, 0).replace(/\},\{/g, '},\n{') + '\n');
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), v);
});

test('a slot keeps its row while the row stays in the window', () => {
  for (let first = 0; first < 200; first++) {
    for (let s = 0; s < 17; s++) {
      const i = virtualSlotRow(first, s, 17);
      assert.ok(i >= first && i < first + 17);
      assert.equal(i % 17, s);
    }
  }
});
